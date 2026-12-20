import type { PixelMapSettings } from '../../domain/project/project-commands'
import type { SavedCanvasEntry, SentPixelMapPayload } from '../pixel-map/sent-screens-store'
import { CanvasMapEditor } from './CanvasMapEditor'

type CanvasMapViewProps = {
  projectId?: string
  columns: number
  rows: number
  settings?: PixelMapSettings
  sentPixelMap?: SentPixelMapPayload
  sentPixelMaps?: SentPixelMapPayload[]
  onSentPixelMapsChange?: (items: SentPixelMapPayload[]) => void
  savedCanvases?: SavedCanvasEntry[]
  onSavedCanvasesChange?: (items: SavedCanvasEntry[]) => void
}

const defaultSettings: PixelMapSettings = { pattern: 'row-major', disabledPanels: [], panelsPerChain: 12, dataPorts: 8, sparePorts: 1, cableStandardLengthM: 10, serviceLoopM: 0.5, powerCablePerPanelM: 0.8, powerBasis: 'unknown', powerConfidence: 'unverified', powerMaximum: 0, powerTypical: 0, powerVoltageV: 230, powerDesignMargin: 0.2, supportPanelWeightKg: 0, supportStructureWeightKg: 0, supportSafetyFactor: 1.5, supportConfidence: 'unverified' }

export function CanvasMapView({ projectId, columns, rows, settings, sentPixelMap, sentPixelMaps, onSentPixelMapsChange, savedCanvases, onSavedCanvasesChange }: CanvasMapViewProps) {
  const current = settings ?? defaultSettings
  const importedList = sentPixelMaps ?? (sentPixelMap ? [sentPixelMap] : [])
  const latestSent = importedList[0] ?? sentPixelMap
  const activeCols = latestSent?.columns ?? columns
  const activeRows = latestSent?.rows ?? rows
  const activeDisabled = latestSent?.disabledPanels ?? current.disabledPanels
  return (
    <section className="builder-view canvas-map-view" aria-labelledby="canvas-map-title">
      <div className="view-heading">
        <div>
          <p className="app-kicker">CanvasMap · composition editor</p>
          <h2 id="canvas-map-title">Arrange screens on a canvas</h2>
        </div>
        <span className="calculation-status">
          {importedList.length > 0
            ? `${importedList.length} imported ${importedList.length === 1 ? 'screen' : 'screens'}`
            : `${activeCols * activeRows - activeDisabled.length} active cabinets`}
        </span>
      </div>
      <div className="canvas-map-toolbar">
        <p>
          {importedList.length > 0
            ? `${importedList.length} ${importedList.length === 1 ? 'screen' : 'screens'} in Imported PixelMap List. Drag or click Place to compose multiple screens.`
            : 'Drag the screen object to position it. Send screens from PixelMap to build your multi-screen composition.'}
        </p>
      </div>
      <CanvasMapEditor
        projectId={projectId}
        columns={activeCols}
        rows={activeRows}
        disabledPanels={activeDisabled}
        label={latestSent?.label}
        imageDataUrl={latestSent?.dataUrl}
        sentPixelMaps={importedList}
        onSentPixelMapsChange={onSentPixelMapsChange}
        savedCanvases={savedCanvases}
        onSavedCanvasesChange={onSavedCanvasesChange}
      />
    </section>
  )
}

# 3D Stage Workspace Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Upgrade the `Stage` tab from its static 2D/CSS-perspective mockup into an interactive real-world **3D LED Stage Workspace** that consumes the LED screens from **Screens sent to CanvasMap list** (`SentPixelMapPayload[]`) and provides Blender-inspired selection, gizmo/keyboard transforms (`Move`, `Rotate`, `Scale`), coordinate spaces (`World` / `Local`), camera presets, projection switching (`Perspective` / `Orthographic`), Single & Quad viewports, Outliner + Properties Inspector, and per-project persistence + **Saved Stages**.

**Architecture:**
- Keep 3D geometry/state transitions, snapping, floor-grounding, undo/redo history, and `localStorage` persistence in pure TypeScript modules (`src/domain/stage/stage-3d-model.ts`, `src/features/stage/stage-store.ts`) with **zero `three` imports** so `AppShell.tsx` and Vitest tests stay lightweight and `three` is never pulled into the startup bundle.
- Isolate Three.js (`three`, `OrbitControls`, `TransformControls`) strictly inside lazy-loaded `StageView` sub-modules (`StageViewport3D.tsx`, `stage-mesh-builder.ts`, `stage-environment.ts`) so `dist/assets/index-*.js` remains unaffected by Three.js weight and `StageView-*.js` owns the 3D engine cleanly.
- Scale scene units in real meters (`1 world unit = 1 m`, `+Y` up, `Y = 0` stage floor, screen front facing `+Z`).

**Tech Stack:** React 19, TypeScript (`strict: true`), Three.js (`three`, `@types/three`), Vite, Vitest (`jsdom`), ESLint.

---

## Global Constraints & Guardrails

1. **Bundle Budget (Critical):**
   - `scripts/verify-bundle-budget.mjs` enforces `dist/assets/index-*.js <= 350 * 1024` bytes (`358400` bytes) and checks that deferred chunk `StageView-` is emitted.
   - `AppShell.tsx` imports `StageView` via `React.lazy`. **Never** import `three` from `AppShell.tsx`, `src/domain/stage/stage-model.ts`, `src/domain/stage/stage-3d-model.ts`, or `src/features/stage/stage-store.ts`.
2. **Offline-First & No Remote Assets:**
   - Do not load CDN HDRIs, remote fonts, or external textures. Build grids, stage deck, lighting, and cabinet fallbacks procedurally in code so offline browser & Tauri builds work cleanly.
3. **Backward Compatibility:**
   - Keep `createStageModel` exported in `src/domain/stage/stage-model.ts` so `tests/unit/stage-model.test.ts` continues passing unchanged.
   - Keep the structural/rigging preview disclaimer visible in the Stage UI.
4. **JSDOM / Headless Test Resilience:**
   - `vitest` runs in `jsdom` where `HTMLCanvasElement.getContext('webgl2')` returns `null`. Wrap `THREE.WebGLRenderer` creation in a safe capability check / `try-catch` so `StageView` renders a non-crashing 3D-unavailable notice in JSDOM while leaving Imported Screens, Outliner, Transform Inspector, Viewports toolbar, and Saved Stages testable.
5. **GPU / Memory Hygiene:**
   - Dispose all Three.js geometries, materials, textures, controls, `ResizeObserver`, and `requestAnimationFrame` loops on object removal, texture reload, and view unmount.
6. **Windows PowerShell 5.1 Shell Syntax:**
   - Use `Push-Location 'C:\Users\user\Documents\Codex\pixelmap-studio'` and `;` (never `&&` or `||`).

---

## Review Focus (Acceptance Criteria)

- **Shared Screen Pipeline:** `Stage` reads directly from the active project's **Screens sent to CanvasMap list** (`SentPixelMapPayload[]`), supports adding multiple screens onto the 3D stage, renders each screen at real physical dimensions (`widthM × heightM` meters) with its rendered PixelMap texture (`dataUrl`) on the LED face and dark cabinet backing + disabled-panel masking.
- **Blender-Style 3D Tools & Controls:**
  - Click-to-select (Raycaster), Outliner selection, empty-click / `Esc` deselect, `A` select all, `Shift+D` duplicate, `Delete` remove.
  - Gizmo & modal transform modes: `Select (Q)`, `Move (G)`, `Rotate (R)`, `Scale (S)` with `X` / `Y` / `Z` axis lock, `World` / `Local` space toggle, Magnet snap (`0.1m` / `0.25m` / `0.5m` move, `5°` / `15°` rotate, `0.1` scale), and multi-step `Undo` (`Ctrl+Z`) / `Redo` (`Ctrl+Shift+Z`).
  - Camera & Viewports: `Orbit` / `Pan` / `Zoom`, **Perspective vs Orthographic (`5`)**, presets (**3D Perspective**, **Front `1`**, **Back `Ctrl+1`**, **Right `3`**, **Left `Ctrl+3`**, **Top `7`**, **FOH Camera `0`**), **Frame Selected (`F`)** / **Frame All (`Home`)**, clickable **XYZ Axis Orientation Widget**, and **Single vs Quad Viewport (`Ctrl+Alt+Q`)** rendering Top + Front + Right + 3D simultaneously via `WebGLRenderer.setViewport` / `setScissor`.
- **Precision & Persistence:**
  - Right-side Properties Inspector supports signed decimal numeric inputs (`X/Y/Z` m, `Rx/Ry/Rz` deg, `Sx/Sy/Sz`, uniform scale lock, **Drop to Floor `Y=0`**, **Reset Transform**).
  - Auto-persists active 3D Stage composition per project (`pixelMap.stageScene.v1:<projectId>`) across reloads and supports **Saved Stages** (`Save stage`, `Load`, `Save`, `Rename`, `Delete`, `Clear all`, JSON export/import).

---

### Task 1: Add Three.js Runtime & Verify Lazy Chunk Isolation

**Files:**
- Modify: `package.json` (`dependencies`: `three`; `devDependencies`: `@types/three`)

**Steps:**
- [ ] Run `Push-Location 'C:\Users\user\Documents\Codex\pixelmap-studio'; npm install three; npm install -D @types/three`.
- [ ] Run `npm run typecheck; npm run build; npm run performance:bundle` to establish baseline chunk sizes (`index-*.js` well below `350 KiB`).

---

### Task 2: Domain 3D Stage Model, Snapping, Alignment, and History

**Files:**
- Create: `src/domain/stage/stage-3d-model.ts` (pure TypeScript, zero `three` imports)
- Preserve: `src/domain/stage/stage-model.ts`
- Test: `tests/unit/stage-3d-model.test.ts`

**Core Types & Helpers to Implement:**
- **Types:**
  - `StageTransformMode = 'select' | 'move' | 'rotate' | 'scale'`
  - `StageCoordinateSpace = 'world' | 'local'`
  - `StageAxisLock = 'free' | 'x' | 'y' | 'z'`
  - `StageCameraPreset = 'perspective' | 'front' | 'back' | 'right' | 'left' | 'top' | 'audience'`
  - `StageProjectionMode = 'perspective' | 'orthographic'`
  - `StageViewportLayout = 'single' | 'quad'`
  - `StageShadingMode = 'rendered' | 'solid' | 'wireframe'`
  - `StageSnapSettings = { enabled: boolean; moveStepM: number; rotateStepDeg: number; scaleStep: number }`
  - `StageEnvironmentSettings = { showGrid: boolean; gridSizeM: number; showStageDeck: boolean; deckWidthM: number; deckDepthM: number; deckHeightM: number; showCabinetSeams: boolean; screenEmissive: number; bgColor: string }`
  - `StageScreenObject`:
    ```ts
    export type StageScreenObject = {
      id: string
      sourceId?: string
      label: string
      columns: number
      rows: number
      widthM: number
      heightM: number
      depthM: number
      disabledPanels: string[]
      imageDataUrl?: string
      position: [number, number, number]     // meters; bottom-center or mesh-center convention — standardize center Y = effectiveHeightM / 2 on floor
      rotationDeg: [number, number, number]  // Euler XYZ in degrees
      scale: [number, number, number]        // positive multipliers (min 0.05)
      uniformScale: boolean
      visible: boolean
      locked: boolean
    }
    ```
- **Pure Functions:**
  - `createStageScreenFromSent(item: SentScreenRef, index: number, floorY?: number): StageScreenObject` (computes `widthM` / `heightM` from `widthM`/`heightM` or `columns * (cabinetWidthM ?? 0.5)`, `rows * (cabinetHeightM ?? 0.5)`, positions center at `y = floorY + heightM / 2`, staggers `x`/`z` slightly for multi-drop).
  - `createStageScreenFromProjectScreen(screen: ProjectScreen, floorY?: number): StageScreenObject` (initial fallback when `sentPixelMaps` is empty).
  - `getEffectiveDimensionsM(obj: StageScreenObject): { widthM: number; heightM: number; depthM: number }`
  - `groundStageObjectToFloor(obj: StageScreenObject, floorY?: number): StageScreenObject` (aligns bottom edge to `floorY`, accounting for scaled height and X/Z tilt bounds cleanly).
  - `clampAndSnapTransform(next, snap: StageSnapSettings)`: snaps position, rotation (`[-360..360]` or normalized), and scale (`>= 0.05`).
  - `duplicateStageObject(obj: StageScreenObject, offsetM?: [number, number, number]): StageScreenObject`
  - `syncStageObjectFromSent(obj: StageScreenObject, sent: SentScreenRef): StageScreenObject` (updates dimensions, cabinet counts, `disabledPanels`, `label`, `imageDataUrl` while preserving 3D `position`, `rotationDeg`, `scale`).
  - `createStageHistory`, `pushStageHistory`, `undoStageHistory`, `redoStageHistory` (capped e.g. 50 steps of `StageScreenObject[]` snapshots).

**Verification:**
- [ ] Write unit tests in `tests/unit/stage-3d-model.test.ts` covering meter sizing fallbacks, grounding (`Y=0` and raised deck `deckHeightM`), snapping, duplication, live sync from `SentPixelMapPayload`, and undo/redo history.
- [ ] Run `Push-Location 'C:\Users\user\Documents\Codex\pixelmap-studio'; npx vitest run tests/unit/stage-3d-model.test.ts tests/unit/stage-model.test.ts`.

---

### Task 3: Project-Scoped Stage Persistence, Saved Stages & `AppShell` Integration

**Files:**
- Create: `src/features/stage/stage-store.ts` (zero `three` imports!)
- Modify: `src/app/AppShell.tsx`
- Test: `tests/unit/stage-store.test.ts`
- Modify (verify/extend if helpful): `tests/unit/app-shell.test.tsx`

**Storage Keys & API (Mirroring `sent-screens-store.ts`):**
- `pixelMap.stageScene.v1:<projectId>` -> `SavedStageScene`:
  - `objects: StageScreenObject[]` (strip `imageDataUrl` when `obj.sourceId` is present so `localStorage` quota isn't exhausted by base64 PNGs; rehydrate from `sentPixelMaps` by `sourceId`)
  - `selectedId: string | null`
  - `stageName?: string`, `activeSavedStageId?: string | null`, `knownSentIds?: string[]`
  - `cameraPreset`, `projection`, `viewportLayout`, `shadingMode`, `transformMode`, `coordinateSpace`, `axisLock`, `snapSettings`, `environment`
  - Exports: `loadStageScene(projectId?)`, `saveStageScene(projectId, scene)`, `clearStageScene(projectId?)`
- `pixelMap.savedStages.v1:<projectId>` -> `SavedStageEntry[]`:
  - `id`, `name`, `objects`, `environment`, `cameraPreset`, `projection`, `thumbnailUrl?`, `createdAt`, `updatedAt`
  - Exports: `loadSavedStages(projectId?)`, `saveSavedStages(projectId, items)`, `clearSavedStages(projectId?)`, `filterAndSortSavedStages(items, query, sortBy)`, `parseSavedStagesJson(raw)`

**`AppShell.tsx` Wiring:**
- Add `savedStagesByProject` state + `updateActiveSavedStages`, clear `clearStageScene(projectId)` and `clearSavedStages(projectId)` inside `handleDeleteProject`.
- Render `<StageView />` whenever `activeProject?.project.screens[0] || activeSentPixelMaps.length > 0 || activeSavedStages.length > 0`.
- Pass props to `<StageView key={activeProjectId ?? 'default'} projectId={activeProjectId} screen={activeProject?.project.screens[0]} sentPixelMaps={activeSentPixelMaps} savedStages={activeSavedStages} onSavedStagesChange={updateActiveSavedStages} />`.

**Verification:**
- [ ] Write unit tests in `tests/unit/stage-store.test.ts` verifying scene save/load, `imageDataUrl` stripping & rehydration by `sourceId`, `SavedStageEntry` save/sort/search/JSON import, and project deletion cleanup.
- [ ] Run `Push-Location 'C:\Users\user\Documents\Codex\pixelmap-studio'; npx vitest run tests/unit/stage-store.test.ts tests/unit/app-shell.test.tsx`.

---

### Task 4: Three.js LED Mesh Builder, Stage Environment, Single/Quad Viewports & Blender Gizmos

**Files:**
- Create: `src/features/stage/stage-mesh-builder.ts`
- Create: `src/features/stage/stage-environment.ts`
- Create: `src/features/stage/StageViewport3D.tsx`

**Implementation Details:**
1. **`stage-mesh-builder.ts`:**
   - Builds a `THREE.Group` (`userData.stageObjectId = obj.id`) sized to `obj.widthM × obj.heightM × obj.depthM`:
     - **Rear Chassis:** Dark metallic `BoxGeometry(widthM, heightM, depthM)` offset slightly backward (`-depthM / 2`) so the emitting LED surface sits cleanly at `+0.005` on the front face.
     - **LED Front Face:** `PlaneGeometry(widthM, heightM)` positioned flush in front of chassis:
       - Generates/caches `THREE.CanvasTexture` (`SRGBColorSpace`, high anisotropy) from `obj.imageDataUrl`. If `obj.disabledPanels.length > 0`, composites semi-opaque dark chassis cutouts over disabled `[col, row]` tiles onto an offscreen canvas so disabled tiles remain visibly turned off in 3D.
       - If `obj.imageDataUrl` is missing, renders a crisp procedural PixelMap grid canvas showing cabinet coordinates and screen label.
       - Supports shading modes: `rendered` (`MeshStandardMaterial` with `map` + `emissiveMap` scaled by `screenEmissive`), `solid` (matte cabinet tones without texture clutter), `wireframe` (`wireframe: true`).
     - **Cabinet Seam Overlay & Selection Frame:** Optional `LineSegments` panel grid (`columns × rows`) + teal `#70d9d0` `EdgesGeometry` selection bounding outline.
   - Provide `disposeObject3D(root: THREE.Object3D)` helper to recursively dispose geometries, materials, and textures.
2. **`stage-environment.ts`:**
   - Builds metric `GridHelper`, custom XYZ floor axis lines, ambient + directional lights, and optional adjustable **Stage Deck** (`Mesh` with beveled top/truss skirt at `Y = 0..deckHeightM` or `-deckHeightM..0` so default stage floor `Y = 0` matches ground or stage deck top consistently — explicitly support deck sitting `[-deckHeightM, 0]` so `Y = 0` is always stage performance floor level!).
3. **`StageViewport3D.tsx`:**
   - **Safe WebGL Init:** Detect/try `new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true })`; if unavailable, render a clean fallback overlay message and exit without throwing.
   - **Camera Management:**
     - Maintain synchronized `PerspectiveCamera` (FOV `45°`) and `OrthographicCamera` (matching vertical framing distance -> ortho frustum size) + switch seamlessly when `projection` toggles (`5` key / button).
     - Preset camera positioning helper (`applyCameraPreset`):
       - `perspective`: `[size * 1.1, size * 0.65, size * 1.35]` looking at target
       - `front`: `[0, targetY, +dist]`, `back`: `[0, targetY, -dist]`
       - `right`: `[+dist, targetY, 0]`, `left`: `[-dist, targetY, 0]`
       - `top`: `[0, +dist, 0.001]` (prevent gimbal flip)
       - `audience` (FOH): `[0, 1.7, Math.max(12, size * 1.6)]` looking at stage center
       - `Frame Selected (F)` / `Frame All (Home)`: compute `THREE.Box3` around target objects and move camera + `OrbitControls.target`.
   - **Single vs Quad Viewport (`Ctrl+Alt+Q`):**
     - In `single` mode: `renderer.setScissorTest(false)`, full viewport render with active camera + `OrbitControls` + `TransformControls`.
     - In `quad` mode: compute 4 quadrant rectangles (`Top [Ortho]`, `Front [Ortho]`, `Right [Ortho]`, `Perspective`) on the shared canvas; render each with `renderer.setViewport` & `renderer.setScissor`, sync `TransformControls` camera to whichever quadrant the pointer is hovering/interacting with, and overlay crisp quadrant labels (`Top`, `Front`, `Right`, `3D Persp`) via lightweight HTML positioned badges.
   - **Blender-Style Selection & Gizmos:**
     - Attach `TransformControls` to the selected `THREE.Group`:
       - Set mode `'translate' | 'rotate' | 'scale'` (hide when `'select'`, visible & active when `'move' | 'rotate' | 'scale'`, or when locked show disabled state).
       - Set `setSpace(coordinateSpace)` (`'world' | 'local'`).
       - Set `showX` / `showY` / `showZ` according to `axisLock` (`'free'` shows all 3 axes; `'x'`/`'y'`/`'z'` isolates that single axis!).
       - Wire Magnet snap: `setTranslationSnap`, `setRotationSnap(THREE.MathUtils.degToRad(rotateStepDeg))`, `setScaleSnap`.
       - Listen to `dragging-changed`: disable `OrbitControls` while dragging gizmo; on drag end (`mouseUp` / `objectChange` end), commit final quantized `[position, rotationDeg, scale]` to React state (pushing a single Undo history entry per completed drag, not 60 intermediate drag frames!).
     - Raycast picking on pointer-up when pointer travel `< 4px` and `TransformControls.axis === null`: pick clicked `StageScreenObject`, or deselect if clicking empty floor.
     - Keyboard shortcuts listener (ignored when `document.activeElement` is `input`, `textarea`, `select`, or `contentEditable`):
       - `Q`: Select tool, `G`: Move tool, `R`: Rotate tool, `S`: Scale tool
       - `X` / `Y` / `Z`: Toggle single-axis constraint (`free` <-> `x`/`y`/`z`) during Move/Rotate/Scale
       - `L`: Toggle `Local` / `World` space (clear button also visible)
       - `1` / `3` / `7` / `0` (and `Numpad1/3/7/0`): Front / Right / Top / FOH Audience (`Shift` or `Ctrl` for Back/Left)
       - `5` (`Numpad5`): Toggle Perspective / Orthographic
       - `F` / `.`: Frame Selected; `Home`: Frame All
       - `Shift+D`: Duplicate Selected; `Delete` / `Backspace`: Remove Selected; `Esc`: Cancel axis lock / clear selection
       - `Ctrl+Z` / `Ctrl+Shift+Z` (or `Ctrl+Y`): Undo / Redo
   - **Export PNG:** `captureScreenshotDataUrl()` renders current view(s) immediately and downloads `stage-3d-<timestamp>.png`. Also expose `captureThumbnailDataUrl()` (`~320px` wide) for **Saved Stages** cards.

---

### Task 5: Stage Studio Workspace UI (Sidebars, Inspector, Toolbar & Saved Stages)

**Files:**
- Modify: `src/features/stage/StageView.tsx`
- Create or Modify: `src/styles/stage.css` (imported only inside `StageView.tsx`, keeping main CSS minimal) or append scoped `.stage-*` classes to `src/styles/tokens.css`
- Create: `src/features/stage/SavedStagesGallery.tsx` (matching `SavedCanvasesGallery.tsx` / `SentScreensGallery.tsx` UX)

**UI Layout & Components:**
1. **Stage Workspace Grid (`.stage-workspace`: Left Sidebar · Center 3D Viewport · Right Properties Inspector):**
   - **Top Header Bar:** Kicker `Stage · 3D Workspace`, Title `3D Stage Planner`, pill summary (`N screens on stage · Total width/area`), preview disclaimer badge.
   - **Left Sidebar:**
     - **Imported PixelMap List (`sentPixelMaps`):** Displays all screens from *"Screens sent to CanvasMap list"* with thumbnail, name, `columns×rows`, real-world `widthM × heightM` m, **`Add to Stage`** button (plus double-click to place). Shows helpful empty link hint (`Send screens from PixelMap to place them on Stage`) when empty.
     - **Scene Outliner:** Hierarchical list of all placed `StageScreenObject` items + Stage Deck entry; highlights selected item, toggles **Visibility** (eye) & **Lock**, and provides **Duplicate** / **Delete** buttons.
   - **Center Viewport Area:**
     - **Blender-Style Toolbar:** Tool buttons (`Select`, `Move`, `Rotate`, `Scale`), Space toggle (`World` / `Local`), Axis filter pills (`Free`, `X`, `Y`, `Z`), Magnet snap toggle (`Magnet: On/Off` + step select), Viewport preset buttons (`3D`, `Front`, `Back`, `Right`, `Left`, `Top`, `FOH`), `Persp / Ortho`, `Single / Quad`, `Frame Selected`, `Frame All`, Shading pills (`Rendered`, `Solid`, `Wireframe`), Overlay checkboxes (`Grid`, `Seams`, `Deck`), Undo / Redo, **`Save stage`**, **`PNG`**.
     - **`StageViewport3D`** container with responsive clamped height (`clamp(360px, calc(100dvh - 380px), 78dvh)`), floating **Orientation Axis Widget** in top-right corner, and subtle **Shortcut Hint Footer** below viewport.
   - **Right Sidebar (Properties Inspector):**
     - **Active Canvas / Stage Name** input (mirrors CanvasMap's `Canvas name` for quick saving).
     - **Selected Screen Transform Inspector** using a **signed decimal `StageNumberInput`** (supports negative numbers `-25.5`, floats like `1.25`, `Enter`/`Blur` commits cleanly without rounding decimals to integers!):
       - **Position (m):** `X`, `Y`, `Z` + **`Drop to Floor (Y=0)`**, **`Center (X=0)`**
       - **Rotation (deg):** `Rx`, `Ry`, `Rz` + quick wing angle presets (`-30°`, `0°`, `+30°`, `90°`)
       - **Scale:** `Sx`, `Sy`, `Sz` + **`Uniform Scale`** lock checkbox + **`Reset Transform`**
       - **Screen Info:** Dimensions in meters (`effW × effH m`), pixels, cabinets, **`Sync Texture from PixelMap`**, **`Delete from Stage`**.
     - **Stage Environment Controls:** Show Grid, Show Deck, Deck Width/Depth/Height (m), LED Glow Brightness slider, Viewport Background color picker.
2. **Bottom Section — `SavedStagesGallery.tsx`:**
   - Full-width gallery underneath `.stage-workspace` with **Save current stage**, Search, Sort (`Most recent`, `Name`, `Screens`), **Clear all**, **Save list** / **Load list** JSON, and per-card **Load**, **Save**, **Rename**, **Delete** + thumbnail preview.

**Verification:**
- [ ] Write component integration tests in `tests/unit/stage-view.test.tsx`:
  - Renders `StageView` in JSDOM cleanly with zero WebGL errors.
  - Shows screens from `sentPixelMaps` in `Imported PixelMap List` and places multiple screens via `Add to Stage`.
  - Switches tool (`Select`/`Move`/`Rotate`/`Scale`), space (`World`/`Local`), axis lock (`X`/`Y`/`Z`), projection (`Persp`/`Ortho`), and viewport layout (`Single`/`Quad`), asserting button/ARIA states.
  - Edits `X`, `Y`, `Z`, `Ry` rotation, and `Scale` in Properties Inspector (including negative & decimal values), tests **Drop to Floor (Y=0)**, **Duplicate**, **Undo / Redo**, and **Remove**.
  - Saves a named 3D stage to **Saved Stages**, modifies the stage, loads back the saved stage, and verifies active scene + Saved Stages persist across component unmount/remount (`projectId` scoped).

---

### Task 6: Final Cross-Cutting Verification & Live Browser Smoke Test

**Files:**
- Verify all unit tests, build, bundle budget, and live Chromium WebGL interaction.

**Checklist:**
- [ ] Run `Push-Location 'C:\Users\user\Documents\Codex\pixelmap-studio'; npm run lint` (0 errors).
- [ ] Run `Push-Location 'C:\Users\user\Documents\Codex\pixelmap-studio'; npm run typecheck` (0 TypeScript errors).
- [ ] Run Vitest across all stage tests plus regression suites:
  `Push-Location 'C:\Users\user\Documents\Codex\pixelmap-studio'; npx vitest run tests/unit/stage-model.test.ts tests/unit/stage-3d-model.test.ts tests/unit/stage-store.test.ts tests/unit/stage-view.test.tsx tests/unit/app-shell.test.tsx tests/unit/sent-screens-gallery.test.tsx tests/unit/pixel-map-view.test.tsx` (and run full `npm test` to confirm no regressions; note any pre-existing unrelated failures separately if present).
- [ ] Run `Push-Location 'C:\Users\user\Documents\Codex\pixelmap-studio'; npm run build; npm run performance:bundle` and verify:
  - `dist/assets/index-*.js` remains `<= 350 KiB` (confirm `three` did NOT enter the startup chunk).
  - `dist/assets/StageView-*.js` exists.
- [ ] Live Browser WebGL Verification (`http://localhost:5173/`):
  - Navigate to `PixelMap`, send 2 screens (`Send to Canvas`) with different sizes/names.
  - Switch to `Stage`, place both screens onto the 3D floor, move/rotate side screen (`Ry = 25°`, `Local` move along wing), test `Move`/`Rotate`/`Scale` gizmos + keyboard shortcuts (`G`, `R`, `S`, `X/Y/Z`), toggle `Quad View` (`Top`/`Front`/`Right`/`3D`) and `Ortho` (`5`), test **Save stage** + reload browser (`F5`) to confirm 3D scene & Saved Stages survive refresh, export 3D PNG, and verify zero WebGL errors or console warnings on tab switch unmount/remount.

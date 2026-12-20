# 3D Stage Workspace — Deep Audit & Pro Rebuild Action Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Transform the current rough Stage prototype into a production-grade **3D LED Stage Studio & Blender-Style Workspace** with clean dark-room CAD ergonomics, crisp real PixelMap textures (fixing inverted UVs and missing artwork), real-world LED staging capabilities (curved arrays, bottom trim height, wing mirroring, edge snapping, overhead truss + performer scale), smooth non-resetting Three.js gizmos (`Select / Move / Rotate / Scale`, `Local / World`, `Magnet` snapping, `Frame Selected / All`, interactive `Quad View`), signed-decimal precision inputs, and thumbnail-backed `Saved Stages`.

---

## Part 1: Forensic Evaluation of Current Implementation (Observed Bugs & UX Flaws)

A direct line-by-line review of `src/features/stage/*`, `src/domain/stage/*`, `src/styles/tokens.css`, `src/app/AppShell.tsx`, and live rendering confirms **12 concrete defects** causing the current "prototype/joke" look and broken feel:

1. **PixelMap Artwork Ignored & Inverted Procedural Canvas (`src/features/stage/stage-mesh-builder.ts:8-11`)**
   - `buildStageScreenMesh` **never loads `obj.imageDataUrl`**. Every placed screen renders the same teal box (`#12323b`) with grid lines instead of the screen's exported PixelMap artwork, test pattern, processor routing colors, or logo.
   - Because line 10 sets `texture.flipY = false` on a `PlaneGeometry`, the drawn label text (`ctx.fillText(obj.label, 12, 24)`) and `disabledPanels` (`col, row`) render **upside down** at the bottom-left of the mesh.
   - `environment.screenEmissive` (`stage-mesh-builder.ts:11`) is ignored (`emissiveIntensity` is hardcoded to `0.65` in `rendered` mode), so the **LED Glow Brightness** slider does nothing.

2. **Full WebGL Scene Teardown & Camera Reset on Every Interaction (`src/features/stage/StageViewport3D.tsx:16-38`)**
   - The single giant `useEffect` depends on `[objects, shadingMode, environment, selectedId, transformMode, coordinateSpace, axisLock, cameraPreset, projection, viewportLayout, onSelect, onTransform]`.
   - Every single selection click, gizmo drag tick (`onTransform` updating `objects`), tool switch (`G/R/S`), or shading toggle destroys the entire `WebGLRenderer`, `Scene`, `OrbitControls`, and `TransformControls`, resetting the user's camera orbit/zoom back to default presets and breaking smooth gizmo dragging while leaking WebGL contexts on repeated interactions.

3. **Broken Gizmo Snapping, Missing Framing & Drag-Corrupted Picking (`StageViewport3D.tsx:30-37`, `StageView.tsx:31,46`)**
   - `TransformControls` never calls `setTranslationSnap`, `setRotationSnap`, or `setScaleSnap`.
   - `StageView.tsx:31` hardcodes `snapSettings: { enabled: true, moveStepM: 0.1, rotateStepDeg: 5, scaleStep: 0.1 }` with zero UI toggle/selector and no `Frame Selected (F)` / `Frame All (Home)` handlers — causing `tests/unit/stage-view.test.tsx:45` to fail (`expected ... to contain 'Magnet: On'`).
   - `onPointerUp` (`StageViewport3D.tsx:32`) does not measure `pointerdown -> pointerup` travel distance (`< 4px`), so orbiting or panning with the mouse fires `onSelect(null)` and **accidentally deselects** the active screen on mouse release. Also `hit.object.parent?.userData.stageObjectId` misses deeper child meshes (like seam lines) compared to walking ancestors cleanly.

4. **Quad Viewports Non-Interactive & Misaligned NDC Picking (`StageViewport3D.tsx:32-36`)**
   - `OrbitControls` binds strictly to `activeCamera`, leaving the Top / Front / Right quadrants static and un-zoomable.
   - Pointer NDC calculation uses `x % (width / 2)`, miscalculating quadrant coordinates and missing visible viewport border lines or active-quadrant highlighting.

5. **Broken `Uniform Scale`, Bypassed `Lock`, and Glitchy Numeric Inputs (`StageView.tsx:11,47,49`)**
   - `Uniform Scale` checkbox (`selected.uniformScale`) does nothing when editing `Sx` / `Sy` / `Sz`.
   - Locking a screen (`obj.locked = true`) does not detach `TransformControls` or disable Inspector inputs — locked screens can still be moved/rotated/deleted.
   - `Num` (`StageView.tsx:11`) uses raw controlled `<input type="number" onChange={(e) => onChange(Number(e.target.value))} />`, making typing `-`, clearing a number, or entering decimals glitchy and polluting `history.past` with intermediate keystrokes instead of committing cleanly on `Enter` / `Blur` like CanvasMap's `CommittedNumberInput`.

6. **Incomplete Undo Boundaries & Out-of-Sync AppShell Storage (`StageView.tsx:32,48,50`, `AppShell.tsx:363-366`)**
   - `onTransform` updates `objects` without pushing to Undo history, so gizmo drags cannot be undone (`Undo` stays disabled).
   - Keyboard listener (`StageView.tsx:38`) omits a dependency array (re-attaches on every render) and closes over stale state patterns (`G`/`5` shortcuts fail or behave inconsistently).
   - `AppShell.tsx:363-366` (`updateActiveSavedStages`) does not call `saveSavedStages(activeProjectId, next)` consistently with `updateActiveSavedCanvases`, and `Stage` loads `main` without `main-stage` full-width shell styling (`AppShell.tsx:412`).

7. **Unprofessional / Unstyled Visual Layout (`tokens.css:451-477`, `StageView.tsx`, `SavedStagesGallery.tsx`)**
   - `@media (max-width: 1050px)` in `tokens.css:477` collapses the entire 3-pane workspace into one cramped vertical stack even in standard desktop sidecar / half-screen windows, burying the toolbar/outliner/viewport/inspector far below the fold.
   - Raw unstyled HTML `<fieldset>` borders appear as harsh white boxes inside `.stage-inspector` (`Position (m)`, `Rotation (deg)`).
   - `Imported PixelMap List` items lack artwork thumbnails, Outliner buttons wrap clumsily inside highlighted blocks, Toolbar buttons are a flat ungrouped soup of raw lowercase labels (`perspective`, `front`, `rendered`, `FREE`), and `SavedStagesGallery.tsx` lacks card preview thumbnails, clean `.sent-actions` button styling, badge chips, and confirmation on `Clear all`.

8. **Missing Essential Pro LED Stage Tools**
   - No **Curved / Concave / Convex LED Wall** geometry option (`curveAngleDeg` / radius curvature segmented smoothly across `columns`!).
   - No **Bottom Trim Height (`bottomY` m)** control (rigging engineers specify screen bottom height above deck/stage floor, e.g. `1.20 m` trim height, alongside center Y).
   - No **Quick Stage Layout Tools**: **Mirror Wing** (mirror across `X=0` with flipped `Ry` yaw for instant symmetrical Stage Left / Stage Right side screens), **Snap Adjacent (Left / Right / Stack Top)** next to an existing wall, **Align Bottom / Center**.
   - No **Stage Scale Reference & Rigging Context**: optional **Overhead Truss Rig / Fly Bars & Hoist Lines** to flown screens, optional **1.75 m Performer Scale Reference**, and live **FOV / FOH Audience Sightline** readout + **Total Stage Area / Pixels** HUD.

---

## Part 2: Target Architecture & Visual Design Standard

### 1. Pro 3-Pane CAD / Studio Layout
- Add `main.main-stage` in `AppShell.tsx` & `tokens.css` (mirroring `main.main-canvas-map`: full width `max-width: none`, tight padding, flex column layout).
- Dedicated stylesheet `src/styles/stage.css` imported inside `StageView.tsx` (keeps startup CSS lean, cleanly scopes `.stage-*` rules without inheriting raw `<fieldset>` quirks):
  - **Top Studio Header & Grouped Toolbar (2 clean compact rows max, segmented tool pills):**
    - Group 1 **Transform:** `Select (Q)`, `Move (G)`, `Rotate (R)`, `Scale (S)`
    - Group 2 **Orientation:** Space (`World` | `Local`), Axis (`Free` | `X` | `Y` | `Z` color-coded)
    - Group 3 **Precision Snap:** `Magnet: On/Off` + Move/Rotate step selector (`0.1 m / 5°`, `0.25 m / 15°`, `0.5 m / 45°`)
    - Group 4 **Viewport & Camera:** Projection (`Persp` | `Ortho` `[5]`), Layout (`Single` | `Quad`), Camera Presets (`3D`, `Front`, `Back`, `Left`, `Right`, `Top`, `FOH`), `Frame Selected (F)`, `Frame All (Home)`
    - Group 5 **Shading & Overlays:** `Rendered` | `Solid` | `Wireframe`, `Grid`, `Seams`, `Deck`, `Truss`, `Scale Fig`
    - Group 6 **History & Actions:** `Undo`, `Redo`, **`Save stage`** (highlighted `#198754`), **`PNG`**
  - **Main 3-Column Studio Dock (`.stage-workspace`)** — stays 3-column down to `860px` (`minmax(220px, 265px) minmax(0, 1fr) minmax(255px, 310px)`):
    - **Left Dock (`Assets & Outliner`):**
      - Collapsible card 1: **Imported PixelMap List** (shows card thumbnail `<img>`, name, `columns×rows`, real `W×H` m, active badge if already on stage, **`Add to Stage`** button + drag/double-click placement).
      - Collapsible card 2: **Scene Outliner** (clean single-line rows: eye visibility icon button, lock icon button, focus target icon button, screen label + meters, duplicate `+`, delete `×`, plus toggleable Scene Props: `Stage Deck`, `Overhead Truss Rig`, `Performer Scale (1.75m)`).
    - **Center `3D Stage Viewport`:**
      - Full responsive WebGL canvas (`clamp(420px, calc(100dvh - 300px), 78dvh)`) with:
        - Floating **Top-Right Interactive Axis Orientation Gizmo** (clickable `+X / -X / +Y / -Y / +Z / -Z` axis pills or compact SVG/Canvas orientation widget synced to live camera rotation!).
        - Floating **Bottom-Left Live Telemetry HUD** (`Objects: N | Active Size | Floor Y=0` + hovered/selected coords + Quad borders & quadrant badges `[Top Ortho]`, `[Front Ortho]`, `[Right Ortho]`, `[3D Perspective]` when in Quad mode).
        - Clean **Shortcut Reference Strip** underneath viewport (`Drag Orbit · Right-Drag Pan · Scroll Zoom · Click Select · Q/G/R/S Tools · X/Y/Z Axis · L Space · 5 Ortho · F Frame · Shift+D Duplicate · Ctrl+Z Undo`).
    - **Right Dock (`Properties Inspector`):**
      - Styled dark panel cards (zero raw browser white `<fieldset>` borders!):
      - **Card 1: Stage & Selected Screen Header** (`Stage name` input + active screen badge/actions: `Focus`, `Duplicate`, `Sync Texture`, `Delete`).
      - **Card 2: Transform (Color-coded Red `X`, Green `Y`, Blue `Z` 3-column grid!):**
        - Position (`X`, `Y`, `Z` m) + **Bottom Trim Height (`Trim Y` m)** convenience input + quick chips (**`Floor Y=0`**, **`Deck Top`**, **`Center X/Z`**)
        - Rotation (`Rx`, `Ry`, `Rz` deg) + wing yaw quick chips (**`-30°`**, **`-15°`**, **`0°`**, **`+15°`**, **`+30°`**, **`90°`**)
        - Scale (`Sx`, `Sy`, `Sz` + working **`Uniform Scale`** lock + **`Reset Transform`**)
      - **Card 3: LED Wall Geometry & Rigging Helpers:**
        - **Curvature (`Curve°`)**: `-90°` to `+90°` horizontal arc slider + input (allows curved concave/convex multi-cabinet touring LED walls built cleanly per-column!).
        - **Snap & Symmetry:** **`Mirror Across X=0`** (creates mirrored opposite wing `-X`, `-Ry`), **`Place Left of` / `Place Right of` / `Stack Above`** selected or main wall!
        - Live Readout: `Effective Size (m)`, `Curve Radius (m)` (when curved), `Pixels`, `Cabinets`, `Aspect Ratio`.
      - **Card 4: Environment & Lighting:**
        - Presets/toggles: `Floor Grid`, `Grid Step (m)`, `Stage Deck (W/D/H m)`, `Overhead Truss & Hoist Lines`, `1.75m Performer Reference`, `LED Glow Brightness` slider (wired live to material `emissiveIntensity`!), `Ambient Light` intensity, `Viewport Background` color.
  - **Bottom Full-Width Section: `Saved Stages`** (`SavedStagesGallery.tsx`):
    - Polished `.sent-screens-section` layout identical to `SavedCanvasesGallery.tsx`: rendered **3D PNG thumbnail previews**, badge chips (`N screens`, dimensions / `Persp`/`Ortho`), active card highlight, Search, Sort, `Clear all` inline confirmation, `Save list` / `Load list` JSON, and per-card `Load` / `Save` / `Rename` / `Delete`.

### 2. Blender 3D Viewport & Interaction Reference Spec
Model the visual polish and ergonomics explicitly after **Blender's 3D Viewport & N-Panel**:
- **Dark Neutral CAD Palette inside the 3D Workspace:**
  - Viewport backdrop gradient (`#21262c` horizon subtly grading to `#161a1f` dark floor), dock panels `#1d2228`, recessed slider/number fields `#13171b` with `1px solid #2f3842`, connected segmented control groups (`gap: 0`, shared radius only on outer corners just like Blender's header radio strips!).
  - **Axis Color Coding Across All Regions:** Red `#ff3352` (`X`), Green `#8bdc00` (`Y`), Blue `#2890ff` (`Z`) on 3D floor origin axes, Toolbar axis-lock pills, Top-Right Orientation Gizmo discs, and Properties N-Panel 3-column inputs!
  - **Blender Active Selection Highlight:** Bright Blender selection orange `#ff9f2c` (`1.5px` / edge outline on the active 3D screen + outliner highlight icon), shifting to amber `#f59e0b` lock badge when `obj.locked = true`.
- **Blender Viewport HUD Overlays (Inside `.stage-viewport-3d`):**
  - **Top-Right Navigation Cluster:**
    1. Rotating interactive **3D Axis Sphere Gizmo** (`+X`, `-X`, `+Y`, `-Y`, `+Z`, `-Z` clickable axis pills synced live to camera quaternion so one click snaps camera to Front/Back/Left/Right/Top!).
    2. Vertical mini navigation strip underneath (matching Blender's 4 vertical icons): **Zoom (`+/-`)**, **Frame Selected (`F`)**, **FOH Camera View (`0`)**, and **Persp / Ortho (`5`)**.
  - **Top-Right Shading Mode Spheres + Overlays Strip (or Header Cluster):** Wireframe / Solid / Rendered sphere icon buttons matching Blender's top-right shading switcher!
  - **Top-Left Monospace Telemetry HUD (Blender Stats style):** Displays active projection/view label (e.g. `User Perspective`, `Front Orthographic`), active tool + coordinate space (`Move · Global`), live delta readout while dragging gizmo (`ΔX: +1.50 m  ΔY: 0.00 m  ΔZ: 0.00 m` or `Rot Y: +30.0°`), and total active dimensions/cabinets.
- **Blender Navigation & Modal Transform Mechanics:**
  - Support Blender **Middle-Mouse Orbit (`MMB`) + `Shift+MMB` Pan + Scroll Zoom** cleanly alongside **trackpad/mouse-friendly Left-drag empty Orbit & Right-drag Pan** so both 3-button mouse users and laptop trackpad users feel right at home.
  - Pressing `G` / `R` / `S` selects Move / Rotate / Scale gizmo immediately; pressing `X` / `Y` / `Z` constrains both the gizmo and renders a full-length color-coded 3D **Blender Axis Guide Line** (`Red X` / `Green Y` / `Blue Z`) through the selected screen's pivot while active!
- **Blender-Style Outliner & N-Panel Hierarchy:**
  - Outliner items use compact single-row hierarchy (`Scene Collection` -> `Stage Props [Stage Deck, Overhead Truss, Performer 1.75m]` + placed LED screens with subtle right-aligned icon toggles for Eye Visibility, Lock, Focus, Duplicate, Delete — never wrapping multi-line colored pills!).
  - Properties N-Panel uses collapsible card headers (`Transform`, `LED Wall & Curve`, `Stage & Environment`) with aligned `3-column` `[X][Y][Z]` number rows (`step=0.05` / decimals, hover-highlight border, commit on `Enter`/`Blur`).

---

## Part 3: Strict Technical Guardrails

1. **Zero `three` Imports Outside Lazy `StageView` Render Modules:**
   - `AppShell.tsx`, `src/domain/stage/stage-model.ts`, `src/domain/stage/stage-3d-model.ts`, and `src/features/stage/stage-store.ts` MUST have zero `three` imports so `dist/assets/index-*.js` remains below `350 KiB` (`scripts/verify-bundle-budget.mjs`).
2. **Preserve Backward Compatibility:**
   - Keep `createStageModel` exported from `src/domain/stage/stage-model.ts` (`tests/unit/stage-model.test.ts`).
   - Retain all Stage preview disclaimer text (`"This preview validates proportion and cabinet layout. It is not a structural or rigging approval."`).
3. **Headless JSDOM Safe + Memory Clean:**
   - WebGL init check prevents crashes in `jsdom` (no `WebGLRenderer` thrown error).
   - All geometries, materials, textures, controls, listeners, and `requestAnimationFrame` loops must be explicitly disposed on cleanup.
4. **PowerShell 5.1:**
   - Use `Push-Location 'C:\Users\user\Documents\Codex\pixelmap-studio'` and `;` (no `&&`).

---

## Part 4: Execution Tasks (Task-by-Task)

### Task 1: Domain Model Upgrade (`stage-3d-model.ts`)
**Files:**
- Modify: `src/domain/stage/stage-3d-model.ts`
- Modify: `tests/unit/stage-3d-model.test.ts`

**Additions & Fixes:**
- Add `curveDeg: number` (`0` = flat, `-90..90` = horizontal concave/convex arc degrees) on `StageScreenObject` (default `0`, backward-compatible in normalizer).
- Expand `StageEnvironmentSettings` with `showTrussRig: boolean`, `trussHeightM: number` (default `6.5`), `showScaleFigure: boolean`, `ambientIntensity: number` (default `0.9`), and `snapSettings` options.
- Add pure helpers:
  - `getScreenBottomY(obj: StageScreenObject): number` & `setScreenBottomTrim(obj: StageScreenObject, trimBottomY: number, floorY?: number): StageScreenObject` (calculates center `Y` from desired bottom trim height!).
  - `applyUniformScaleChange(prevScale, axisIndex, nextValue, uniformScale): [number, number, number]` (preserves proportional ratios across all axes when `uniformScale === true`!).
  - `mirrorStageScreenX(obj: StageScreenObject): StageScreenObject` (flips `position[0] = -obj.position[0]`, `rotationDeg[1] = -obj.rotationDeg[1]`, `rotationDeg[2] = -obj.rotationDeg[2]`, flips `curveDeg`, adjusts label e.g. Left/Right cleanly!).
  - `snapStageObjectAdjacent(target: StageScreenObject, reference: StageScreenObject, side: 'left' | 'right' | 'top', gapM?: number): StageScreenObject` (places edge-to-edge cleanly in 3D space!).
  - `computeCurveRadiusM(widthM: number, curveDeg: number): number | null`.
- Update unit tests in `tests/unit/stage-3d-model.test.ts` for trim height, uniform scale ratios, wing mirroring, adjacent placement, curve radius, and backward-compatible defaults.

---

### Task 2: Storage, Scene Normalization & `AppShell` Sync (`stage-store.ts`, `AppShell.tsx`)
**Files:**
- Modify: `src/features/stage/stage-store.ts`
- Modify: `src/app/AppShell.tsx`
- Modify: `src/styles/tokens.css` (add `.main-stage` layout rule alongside `.main-canvas-map`)
- Modify: `tests/unit/stage-store.test.ts`

**Changes:**
- Normalize legacy/incomplete `StageScreenObject` fields (`curveDeg ?? 0`, `uniformScale ?? true`, `visible ?? true`, `locked ?? false`) and `StageEnvironmentSettings` defaults cleanly inside `loadStageScene` & `loadSavedStages`.
- Ensure `saveStageScene` preserves `activeSavedStageId` cleanly across refreshes.
- In `AppShell.tsx`:
  - Import & call `saveSavedStages(activeProjectId, next)` inside `updateActiveSavedStages`.
  - Pass `className={activeView === 'CanvasMap' ? 'main-canvas-map' : activeView === 'Stage' ? 'main-stage' : undefined}` on `<main>` so Stage renders as a full-bleed 3D studio workspace!

---

### Task 3: True Textured + Curved 3D LED Mesh Builder & Rigging Props (`stage-mesh-builder.ts`, `stage-environment.ts`)
**Files:**
- Rewrite: `src/features/stage/stage-mesh-builder.ts`
- Rewrite: `src/features/stage/stage-environment.ts`

**`stage-mesh-builder.ts` Architecture:**
- **Texture Cache & Upright UV Fix:**
  - Cache loaded `HTMLImageElement` / `THREE.Texture` per `imageDataUrl + disabledPanels.join(',')` key (with async `Image()` onload trigger callback `onTextureReady` so texture swaps immediately render!).
  - Render into an offscreen composite canvas with **normal top-left UV orientation (`texture.flipY = true`, `THREE.SRGBColorSpace`, `maxAnisotropy`)**:
    1. If `obj.imageDataUrl` is present, draw the full PixelMap exported image cleanly onto the LED texture canvas; otherwise generate a dark contrast calibration LED grid showing `obj.label`, cabinet columns/rows, and subtle resolution info.
    2. For each `[col, row]` in `obj.disabledPanels`, overlay dark powered-off cabinet chassis cutouts (`rgba(8, 12, 16, 0.92)` + diagonal crosshatch) right at `[col, row]` in proper top-to-bottom coordinates!
- **Curved & Flat Geometry:**
  - Build segmented `PlaneGeometry(widthM, heightM, Math.max(1, columns), Math.max(1, rows))` (or facet curve vertices per column when `Math.abs(obj.curveDeg) >= 0.5`) + matching rear dark metallic chassis (`BoxGeometry` / extruded backplate per segment or matching segmented shell) so both flat and curved LED screens look physically substantial!
  - Wire `environment.screenEmissive` directly to `emissiveIntensity` (only illuminating lit/non-disabled LED areas via `emissiveMap = texture`!).
  - Support `rendered` (full PixelMap `map` + emissive LED glow), `solid` (clean metallic slate cabinet + dark grid lines), and `wireframe` (`wireframe: true`).
  - Selection highlight: crisp `#70d9d0` bounding outline + lock tint indicator (`#f59e0b` amber outline when locked!) so locked screens are visually unmistakable in 3D!

**`stage-environment.ts` Architecture:**
- Dark studio floor grid (`GridHelper` scaled cleanly) + RGB origin X/Y/Z axis floor markers.
- Stage Deck with clean beveled metallic trim edge and dark matte performance top (`y = [-deckHeightM .. 0]`).
- Optional **Overhead Rigging Truss Box Frame** (`trussHeightM`) + subtle steel hoist drop cables from truss bar down to top corners of any flown LED screens (`screenBottomY > 0.05m`).
- Optional **1.75 m Performer Human Scale Figure** (sleek minimalist silhouette/mannequin mesh at `[0, 0, 1.5]` or `[deckLeft, 0, ...]` so stage proportions feel concrete immediately).
- Studio Lighting: `HemisphereLight` + `DirectionalLight` (key) + subtle rim light + adjustable `ambientIntensity`.

---

### Task 4: Imperative Non-Resetting Three.js Engine, Interactive Quad View, Axis Gizmo & Snapping (`StageViewport3D.tsx`)
**Files:**
- Rewrite: `src/features/stage/StageViewport3D.tsx`

**Architecture (Zero Teardown During Transforms!):**
1. **Persistent Mount Setup (`useEffect([], ...)`):**
   - Check WebGL availability safely (`jsdom` guard + `try/catch`).
   - Create `WebGLRenderer` (capped DPR `Math.min(window.devicePixelRatio || 1, 2)`), `Scene`, `PerspectiveCamera`, `OrthographicCamera`, 3 quad ortho cameras (`topCam`, `frontCam`, `rightCam`), per-camera `OrbitControls` (4 lightweight `OrbitControls` or dynamically switched active `OrbitControls` for Single + Quad pan/zoom!), and `TransformControls`.
   - Maintain mutable `meshesRef: Map<string, THREE.Group>` and `envGroupRef`.
   - Expose imperative handle via `useImperativeHandle` (`frameSelected()`, `frameAll()`, `applyPreset(preset)`, `capturePngDataUrl()`, `captureThumbnailDataUrl(maxWidth)`).
2. **Incremental Scene Graph Reconciliation (`useEffect`s):**
   - **Objects Sync (`[objects, shadingMode, environment.showCabinetSeams, environment.screenEmissive, selectedId]`):** add/update/remove only changed screen groups and sync world/mesh transforms (while `!transformDraggingRef.current`, so external Inspector/Undo updates reflect immediately without resetting camera or active gizmo drag!).
   - **Environment Sync (`[environment]`):** rebuild/update only `envGroupRef` lights, grid, deck, truss, scale figure, and `scene.background`.
   - **Gizmo & Snap Sync (`[selectedId, transformMode, coordinateSpace, axisLock, snapSettings, objects]`):**
     - If `selectedObj` is missing or `selectedObj.locked` or `transformMode === 'select'`: `transform.detach()` (enforce Lock in 3D!).
     - Otherwise attach to selected `THREE.Group`, set `mode` (`'translate' | 'rotate' | 'scale'`), `setSpace(coordinateSpace)`, `showX`/`showY`/`showZ` per `axisLock`, and apply **`setTranslationSnap` / `setRotationSnap` / `setScaleSnap`** whenever `snapSettings.enabled` is true (or `null` when Magnet is off)!
   - **Gizmo Drag -> Single Undo Commit:**
     - During drag: update live HUD readout (`liveTransformRef`) or preview Inspector cleanly (`onTransformPreview`), and ONLY push a committed Undo step on `dragging-changed (value === false)` (`onTransformCommit`)!
     - Also clamp `scale >= 0.05` and apply proportional scaling if `selectedObj.uniformScale` is true during `scale` drags!
3. **Reliable Raycast Selection + Interactive Quad Viewports:**
   - Record `pointerdown` screen coords `[downX, downY]`; only pick in `pointerup` if Euclidean pointer movement `< 4px` and `!transform.dragging`.
   - Walk ancestors from `hit.object` up to find `userData.stageObjectId`.
   - In **Quad View**: normalize NDC accurately against each quadrant (`Top`: top-left, `Front`: bottom-left, `Right`: top-right, `3D Persp`: bottom-right), highlight active hovered/clicked quadrant, render crisp CSS divider crosshairs + quadrant camera labels.
4. **Interactive Top-Right Axis Orientation Widget (HUD):**
   - Render an intuitive clickable XYZ orientation compass/buttons (`+X Right`, `-X Left`, `+Y Top`, `+Z Front`, `-Z Back`, `3D`) synced with camera rotation so users can orient viewports with one click just like Blender's viewport gizmo!

---

### Task 5: Pro Blender-Grade `StageView`, `SavedStagesGallery`, and `stage.css`
**Files:**
- Rewrite: `src/features/stage/StageView.tsx`
- Rewrite: `src/features/stage/SavedStagesGallery.tsx`
- Create: `src/styles/stage.css` (imported by `StageView.tsx`)
- Clean up stale 2D/old CSS rules in `src/styles/tokens.css` (keep PixelMap/CanvasMap untouched; remove dead/colliding `.stage-*` overrides that caused white fieldsets / early collapse).

**Key Fixes & Polish:**
1. **`StageNumberInput` (replacing buggy `Num`):**
   - Local draft editing while focused (`allowNegative`, configurable `step` & precision, commits cleanly on `Enter` / `Blur` WITHOUT pushing 1-character edits into Undo history!).
2. **All Required Controls & Tests Wired Cleanly:**
   - **Toolbar Controls:**
     - `Select (Q)`, `Move (G)`, `Rotate (R)`, `Scale (S)` (`aria-pressed`)
     - `World` / `Local` (`aria-pressed`)
     - Axis locks `FREE`, `X`, `Y`, `Z` (`aria-pressed`)
     - **`Magnet: On` / `Magnet: Off`** (`aria-pressed={snapSettings.enabled}`) + Snap step `<select aria-label="Snap step">` (`0.1 m`, `0.25 m`, `0.5 m`, `1 m`)!
     - **`Persp` / `Ortho`** (`aria-pressed={projection === 'orthographic'}`)
     - **`Single` / `Quad`** (`aria-pressed={layout === 'quad'}`)
     - **`Frame Selected`** (`F`) & **`Frame All`** (`Home`)
     - Shading switcher (`Rendered` | `Solid` | `Wireframe`) + `Undo` / `Redo` + **`Save stage`** + **`PNG`**
   - **Keyboard Shortcuts (`useEffect` cleanly handling stable refs/callbacks):**
     - `Q / G / R / S`, `L`, `X / Y / Z`, `5` (Ortho toggle), `M` (Magnet snap toggle), `1 / 3 / 7 / 0` (Front/Right/Top/FOH + Shift/Ctrl inverse), `F` (Frame Selected), `Home` (Frame All), `Ctrl+Alt+Q` (Quad View), `Shift+D` (Duplicate), `Delete`/`Backspace` (Remove), `Ctrl+Z` / `Ctrl+Shift+Z` / `Ctrl+Y` (Undo/Redo), `Esc` (Clear axis / deselect).
3. **Inspector & Outliner Ergonomics:**
   - Styled `.stage-card` sections (zero unstyled HTML `<fieldset>` white boxes!), 3-column axis-tinted (`X` crimson border accent, `Y` emerald accent, `Z` azure accent) inputs, **Bottom Trim Height (`Trim Y` m)** input, **Mirror Wing X**, **Align Adjacent (`Left`, `Right`, `Above`)**, **Uniform Scale** working proportionally, **Lock** disabling transform inputs & gizmo cleanly, and `Imported PixelMap List` thumbnails!
4. **Thumbnail-Backed `SavedStagesGallery.tsx`:**
   - Captures `320px` 3D viewport PNG thumbnail (`captureThumbnailDataUrl`) on **Save stage** / **Save current stage** / card **Save** overwrite.
   - Matches `SavedCanvasesGallery.tsx` styling (`sent-screens-section`, `.sent-item`, `.sent-thumb`, `.sent-badges`, `.sent-actions` with `Load`, green `Save`, `Rename`, `Delete`, `Confirm clear`).

---

### Task 6: Comprehensive Test Suite & Full Verification

**Files:**
- Modify/Expand: `tests/unit/stage-3d-model.test.ts`
- Modify/Expand: `tests/unit/stage-store.test.ts`
- Rewrite/Expand: `tests/unit/stage-view.test.tsx`
- Verify existing: `tests/unit/stage-model.test.ts`, `tests/unit/app-shell.test.tsx`, `tests/unit/sent-screens-gallery.test.tsx`, `tests/unit/pixel-map-view.test.tsx`

**Test Assertions to Include in `tests/unit/stage-view.test.tsx`:**
1. Renders `3D Stage Planner`, imported screens with thumbnails/sizes, outliner, and fallback cleanly without WebGL in JSDOM.
2. Places multiple screens (`Add to Stage`), mirrors a wing (`Mirror Wing X=0`), aligns adjacent, edits `Trim Y`, `X/Y/Z` decimals (`-1.25`), `Rx/Ry/Rz`, curved wall degrees (`Curve`), enforces **Uniform Scale** proportionality, and enforces **Lock** (prevents Inspector edits/removal when locked).
3. Exercises `Magnet: On/Off` + `0.1 m` / `0.25 m` step select, `Frame Selected`, `Frame All`, `Persp/Ortho`, `Single/Quad`, Undo/Redo, and keyboard shortcuts (`G`, `R`, `S`, `X`, `L`, `5`, `Delete`, `Ctrl+Z`).
4. Exercises **Saved Stages** (`Save stage`, `Load`, card `Save`, `Rename`, `Delete`, `Clear all` confirmation) and persistence across component unmount/remount (`projectId` scoped).

**Verification Commands (PowerShell 5.1):**
- [ ] `Push-Location 'C:\Users\user\Documents\Codex\pixelmap-studio'; npm run lint`
- [ ] `Push-Location 'C:\Users\user\Documents\Codex\pixelmap-studio'; npm run typecheck`
- [ ] `Push-Location 'C:\Users\user\Documents\Codex\pixelmap-studio'; npx vitest run tests/unit/stage-model.test.ts tests/unit/stage-3d-model.test.ts tests/unit/stage-store.test.ts tests/unit/stage-view.test.tsx tests/unit/app-shell.test.tsx tests/unit/sent-screens-gallery.test.tsx tests/unit/pixel-map-view.test.tsx`
- [ ] `Push-Location 'C:\Users\user\Documents\Codex\pixelmap-studio'; npm run build; npm run performance:bundle`
- [ ] **Mandatory Visual Browser Inspection (`http://localhost:5173/`):**
  - Open `PixelMap`, send 2 screens (`Main wall` + `Side wing`) with custom text/grid (`Send to Canvas`).
  - Open `Stage`: add both screens, inspect **actual upright PixelMap texture** on the 3D LED faces, curve the main wall (`Curve = 20°`), mirror side wing across `X=0`, verify overhead truss + hoist cables + `1.75m` performer figure, adjust **LED Glow Brightness** slider live, test `Move (G)` / `Rotate (R)` / `Scale (S)` gizmos + `Magnet` snap + `Single / Quad` viewports + `Front/Top/FOH`, verify dragging mouse to orbit does NOT deselect screen, **Save stage**, reload (`F5`) to confirm persistence, export PNG, and verify zero WebGL / console errors and responsive 3-column desktop UI!

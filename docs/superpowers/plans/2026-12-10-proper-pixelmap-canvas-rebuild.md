# Proper PixelMap and CanvasMap Rebuild Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Restore the practical canvas-based PixelMap and CanvasMap workflow from the legacy app while keeping the new React/Tauri app fast, local-first, and maintainable.

**Architecture:** Keep screen calculations and persistence in the existing domain layer. Replace the current HTML cabinet-button presentation with a focused 2D canvas editor module for PixelMap, and add a separate CanvasMap object-editor module that consumes exported PixelMap snapshots. Keep engineering summaries below the editors, lazy-load heavy editor code, and preserve the current keyboard-accessible controls around the canvas.

**Tech Stack:** React, TypeScript, Vite, Canvas 2D, Vitest, existing Tauri shell. No new runtime dependency.

**Spec:** Legacy reference inspected at `C:/Users/user/OneDrive/Desktop/v3`; sample references at `C:/Users/user/OneDrive/Desktop/sample`.

## Global Constraints

- Product Profile in Screen Builder is a compact pixel-pitch selector, not a long profile list.
- Supported pitch choices include P1.9, P2.0, P2.6, P2.9, P3.9, P4.0, P4.8, P5.9, P6.6, P8, P10, and Custom.
- Do not expose the company name in app UI, reports, source labels, or profile labels.
- Preserve local-first persistence, worker-backed calculations, optional AI, and Tauri performance.
- Electrical, processor, cable, and structural values remain planning estimates requiring professional review.
- PixelMap must support physical-dimension and panel-count workflows, cabinet resolution, fit-to-screen, 1:1, numbering, disabled cabinets, and PNG/JPEG/outline export.
- CanvasMap must support imported PixelMap objects, drag positioning, resize, crop, rotation, duplicate/delete, rulers/grid/snap, zoom, fit, 1:1, save, and PDF-ready output.

## Review Focus

- A 25×18 wall must render as a usable canvas without creating hundreds of DOM nodes.
- Non-integer physical dimensions must follow the selected exact/round-up/round-down policy and show the actual built size.
- Disabled cabinets must remain visible in the map and be excluded from active counts.
- PixelMap-to-CanvasMap transfer must preserve resolution, aspect ratio, and cabinet metadata.
- Mobile and tablet views must keep the editor inside the viewport while allowing internal canvas scrolling/zooming.

---

### Task 1: Compact pitch selection

**Files:**
- Modify: `src/features/screen-builder/ScreenBuilder.tsx`
- Modify: `src/styles/tokens.css`
- Test: `tests/unit/screen-builder-pitch-selector.test.tsx`

**Interfaces:**
- Produces a `pixelPitch` selection consumed by the existing screen calculation inputs.

- [ ] Write a failing render test asserting the selector exposes the supported pitches and does not render the long product profile list by default.
- [ ] Run the focused test and verify it fails against the current profile picker.
- [ ] Replace the profile list with a compact pitch selector and an optional details disclosure.
- [ ] Run the focused test and verify it passes.
- [ ] Run Screen Builder persistence tests.

### Task 2: PixelMap canvas model and renderer

**Files:**
- Create: `src/features/pixel-map/pixel-map-canvas-model.ts`
- Create: `src/features/pixel-map/PixelMapCanvas.tsx`
- Modify: `src/features/pixel-map/PixelMapView.tsx`
- Modify: `src/styles/tokens.css`
- Test: `tests/unit/pixel-map-canvas-model.test.ts`
- Test: `tests/unit/pixel-map-canvas.test.tsx`

**Interfaces:**
- `buildPixelMapCanvasModel(input): PixelMapCanvasModel` returns actual dimensions, panel count, pixel resolution, panel states, and numbering coordinates.
- `PixelMapCanvas` accepts `columns`, `rows`, `panelPixelWidth`, `panelPixelHeight`, `disabledPanels`, `pattern`, and `onTogglePanel`.

- [ ] Add failing model tests for 6m×3m P3.9 with 500mm cabinets, round-up behavior, panel numbering, and disabled panels.
- [ ] Add failing render tests for canvas presence, fit/1:1 controls, and no per-panel button grid.
- [ ] Implement the model using existing calculation semantics.
- [ ] Implement a canvas renderer with device-pixel-ratio scaling, cabinet fills, labels, disabled states, and pointer hit testing.
- [ ] Add fit, zoom, 1:1, and export controls without placing large walls in the DOM.
- [ ] Run focused tests and full PixelMap tests.

### Task 3: CanvasMap object editor

**Files:**
- Create: `src/features/canvas-map/canvas-map-model.ts`
- Create: `src/features/canvas-map/CanvasMapEditor.tsx`
- Modify: `src/features/canvas-map/CanvasMapView.tsx`
- Modify: `src/styles/tokens.css`
- Test: `tests/unit/canvas-map-model.test.ts`
- Test: `tests/unit/canvas-map-editor.test.tsx`

**Interfaces:**
- `CanvasMapObject` stores id, source, data URL, x/y, width/height, rotation, crop, and metadata.
- `CanvasMapEditor` supports selected object state and callbacks for move, resize, crop, rotate, duplicate, delete, save, and export.

- [ ] Add failing model tests for object creation from PixelMap metadata, aspect-ratio-preserving resize, crop normalization, and bounds clamping.
- [ ] Add failing UI tests for object list, selected object controls, and empty-map guidance.
- [ ] Implement the canvas object editor with pointer drag and transform handles, grid/rulers, snap toggle, zoom, fit, and 1:1.
- [ ] Keep the canvas virtualized at the bitmap level, not as one DOM element per cabinet.
- [ ] Run focused tests and existing CanvasMap tests.

### Task 4: PixelMap-to-CanvasMap transfer and persistence

**Files:**
- Modify: `src/domain/project/project-commands.ts`
- Modify: `src/domain/project/project-document.ts`
- Modify: `src/app/AppShell.tsx`
- Modify: `src/features/pixel-map/PixelMapView.tsx`
- Modify: `src/features/canvas-map/CanvasMapView.tsx`
- Test: `tests/unit/pixel-map-canvas-transfer.test.ts`

**Interfaces:**
- `createCanvasMapObjectFromPixelMap(input): CanvasMapObject` creates a durable object snapshot.
- Project documents persist CanvasMap objects and restore them through open/recent/draft recovery.

- [ ] Add failing transfer tests for resolution/aspect ratio/metadata preservation and disabled cabinet metadata.
- [ ] Implement Send to Canvas and durable project persistence.
- [ ] Add save/load regression coverage.
- [ ] Run the full test suite.

### Task 5: PDF-ready output and release verification

**Files:**
- Modify: `src/features/documents/DocumentsView.tsx`
- Modify: `src/domain/documents/project-document.ts`
- Modify: `docs/COMPANY-LIBRARY-INVENTORY.md` if wording needs cleanup
- Test: `tests/unit/canvas-map-report.test.tsx`

- [ ] Add a failing report test asserting the active CanvasMap layout and screen metadata are included.
- [ ] Implement report sections from the actual persisted canvas objects, not placeholder grid data.
- [ ] Run lint, typecheck, all tests, production build, bundle budget, browser QA at 1280×800, 800×900, 375×812, and native build/verification.
- [ ] Confirm restricted company-name scan is clean in `src`, `docs`, and generated UI strings.

## Self-review

The plan covers the requested pitch simplification, legacy PixelMap behavior, legacy CanvasMap behavior, transfer/persistence, PDF output, responsive behavior, and native verification. The editor is intentionally split from engineering calculations so large installations remain performant and the new app does not inherit the old monolithic state file.

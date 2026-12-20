# Real-World Processor Routing Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Route LED cabinets across processor rigs using contiguous even zones and whole-line port assignments, with selectable left/right, top/bottom, and sequential modes.

**Architecture:** Keep routing decisions in multi-processor-layout.ts, exposing zone partitioning and line grouping as pure helpers. Keep the existing Advanced-section controls and persisted PixelMapSettings option as the UI boundary, and prove behavior with unit tests plus the existing gallery/UI regression suite.

**Tech Stack:** TypeScript, React, Vitest, Vite, ESLint.

**Spec:** User request in the current task.

## Global Constraints

- Preserve all existing assertions in tests/unit/sent-screens-gallery.test.tsx and tests/unit/pixel-map-view.test.tsx.
- Use PowerShell 5.1 command syntax with Push-Location and semicolons, not &&.
- Run lint, typecheck, Vitest, build, and bundle-budget verification before completion.

## Review Focus

- Two processors on an even-width wall must receive contiguous Left/Right halves.
- Top/Bottom mode must partition rows contiguously and preserve full straight lines.
- A line that is below port capacity must not be split merely because another port has spare capacity.
- More lines than ports must group complete rows/columns before considering fallback packing.
- Processor capacity overflow must report unrouted cabinets without exceeding port or processor ceilings.

### Task 1: Validate routing specification with focused tests

**Files:**
- Modify: tests/unit/multi-processor-layout.test.ts

- [x] Add assertions for default Left/Right zones, Top/Bottom zones, sequential fallback, and single-processor straight row/column routing.
- [x] Run the focused routing and sent-gallery tests and confirm the specification is executable.

### Task 2: Implement zone-aware line routing

**Files:**
- Modify: src/features/pixel-map/multi-processor-layout.ts
- Modify: src/features/pixel-map/PixelMapTopologyTools.tsx
- Modify: src/features/pixel-map/PixelMapAdvancedSection.tsx

- [x] Partition rectangular selections evenly by columns or rows.
- [x] Route one whole row/column per port when line count and capacity allow.
- [x] Group whole lines when line count exceeds active ports; only split oversized lines or use sequential fallback when necessary.
- [x] Expose and persist the zone-mode selector while retaining existing routing modes.

### Task 3: Full verification

- [ ] Run npm run lint.
- [ ] Run npm run typecheck.
- [ ] Run vitest / npm test.
- [ ] Run npm run build.
- [ ] Run npm run performance:bundle.

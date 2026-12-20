# PixelMap Studio performance QA

## Budget gates

| Measurement | Budget | Instrumentation |
|---|---:|---|
| Home recent-project load / cold-start proxy | 2,000 ms | data-home-cold-start-ms and data-home-cold-start-budget |
| Project open | 1,000 ms | data-project-open-ms and data-project-open-budget |
| Screen calculation | 100 ms | performance-monitor with screen-calculation |
| Input response | 50 ms | performance-monitor with input-response |

## Automated bundle gate

Run the production build followed by npm run performance:bundle. The gate requires:

- the main application chunk to remain below 350 KB uncompressed;
- separate screen-calculation and PixelMap worker chunks;
- separate lazy chunks for Stage, CanvasMap, Documents, AI, and Product Library.

This prevents deferred features from being pulled into the native startup path by accident.

## Manual desktop checks

- Start the Tauri app from a clean launch and record Home timing.
- Open a representative project and record project-open timing.
- Edit width, height, pitch, and cabinet values; confirm the UI remains responsive.
- Generate a 12 × 6 and a larger production topology; confirm no renderer freeze.
- Open Stage and Documents; confirm their chunks load only on demand.
- Open and close the AI panel with network disabled; confirm offline behavior.
- Observe memory after Home, PixelMap, Stage, and Documents in that order.
- Repeat on a clean Windows machine with WebView2 and the supported native build toolchain.

## Native startup measurement

After a successful native build and artifact verification, run npm run native:benchmark. The command launches the packaged executable, waits for its top-level window, records launch-to-window time and working-set memory, prints JSON, and exits non-zero if the window is not ready within 15 seconds. Set PIXELMAP_NATIVE_BENCHMARK_OUTPUT to save the JSON record and PIXELMAP_NATIVE_STARTUP_TIMEOUT_MS to change the timeout. This is only the startup gate; project-open, large-topology, Stage, and repeated-navigation checks remain manual because they require interacting with the packaged UI.

## Release rule

Any failed budget is a release investigation item. It is not silently waived because the feature is functionally correct. Electrical, power, cable, and structural values remain planning outputs until reviewed by the responsible engineer or installer.

## Screen-size rounding policy

Screen Builder exposes three policies because LED procurement and architectural intent are different inputs:

- **Round up for procurement** is the default. It selects complete cabinets needed to cover the requested physical size and avoids ordering an undersized wall.
- **Exact when divisible** reports an exact cabinet fit when the requested width and height divide evenly by cabinet dimensions. A non-divisible request remains visible with a warning rather than being silently presented as exact.
- **Manual cabinet count** is for an explicitly specified cabinet matrix. The app warns when that matrix is smaller than the requested physical dimensions.

The internal calculation keeps full numeric precision. Display labels may be rounded for readability, while planned physical dimensions and safety ceilings remain derived from the selected cabinet matrix.

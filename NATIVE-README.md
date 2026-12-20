# PixelMap Studio native shell

The desktop target is Tauri 2 with the existing Vite build as its renderer. The shell is deliberately thin: project editing, workers, and rendering stay in the web layer; native APIs are added only through explicit capability adapters. The production CSP does not permit eval or broad outbound network access; a future connected AI/MCP adapter must add an explicit, reviewed origin and capability rather than widening the default shell.

The AI boundary is provider-neutral in src/domain/ai/connected-assistant-contract.ts. It supports hosted, local, and MCP provider descriptors, explicit tool selection, and reviewable proposals. No provider SDK, credential, or network transport is bundled until a provider is intentionally configured.

## Local development

Install the Tauri CLI once, then run npm run tauri:dev.

For a release package, run npm run tauri:build.

## Windows build prerequisite

The Vite/web build can pass without the native compiler, but a Windows desktop executable cannot be produced until the machine has:

- Visual Studio Build Tools 2022 with **Desktop development with C++**
- MSVC v143 (or newer compatible MSVC) toolset
- Windows 10/11 SDK
- WebView2 Runtime
- Rust stable with the MSVC target (x86_64-pc-windows-msvc)

Run npm run native:preflight first, then npm run tauri:build followed by npm run native:verify. The preflight fails quickly with the missing prerequisite and its fix. A successful frontend build is not a successful native build: the verification command requires both src-tauri/target/release/bundle/ installer artifacts and a non-empty src-tauri/target/release/pixelmap-studio.exe before measuring desktop performance. Run npm run release:check before the native build to verify the web release contract and bundle budget.

### Recommended installation path

The prerequisites can be installed with the official Visual Studio Build Tools installer. From an elevated PowerShell prompt, use the following command (review the installer prompt before accepting):

```powershell
winget install --id Microsoft.VisualStudio.2022.BuildTools --exact --override "--wait --passive --norestart --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended"
```

If `winget` is unavailable, install **Build Tools for Visual Studio 2022** from Microsoft and select **Desktop development with C++**, the MSVC v143 toolset, and a Windows 10/11 SDK. After installation, open a fresh **Developer PowerShell for VS 2022** and run:

```powershell
rustup target add x86_64-pc-windows-msvc
npm run native:preflight
npm run release:check
npm run tauri:build
npm run native:verify
npm run native:benchmark
```

Do not use a browser/Vite build as a substitute for the native checks. `native:benchmark` is valid only after `native:verify` confirms a real packaged executable.

The current development machine has WebView2 and Rust, but does not have MSVC or the Windows SDK. Its native build is therefore intentionally classified as **not yet verified**.

The first native milestone is startup and project-open measurement. Do not enable filesystem or dialog permissions beyond the capabilities required by the feature under test.

## Performance rules

- Keep the initial bundle limited to Home, project lifecycle, Screen Builder, and PixelMap.
- Keep Stage, PDF, AI, and cloud modules lazy-loaded.
- Keep calculation and topology generation in workers.
- Never perform large project serialization or export work on the UI thread.
- Benchmark cold start, project open, input response, worker calculation, and memory after each major feature.

## Native verification record

1. Run npm run native:preflight and retain the output.
2. Run npx tauri info and retain the output.
3. Run npm run tauri:build from a clean working tree.
4. Run npm run native:verify; it must confirm the release executable and bundle artifacts exist.
5. Launch the packaged application and measure the checks in docs/PERFORMANCE-QA.md.
6. Record pass/fail results and machine details before calling the desktop target release-ready.

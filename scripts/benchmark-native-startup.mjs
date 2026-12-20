import { existsSync, writeFileSync } from 'node:fs'
import { spawn, spawnSync } from 'node:child_process'
import { resolve } from 'node:path'
import process from 'node:process'
import { fileURLToPath, URL } from 'node:url'

/* global console, performance, setTimeout */

const root = resolve(fileURLToPath(new URL('..', import.meta.url)))
const executable = resolve(process.argv[2] ?? root + '/src-tauri/target/release/pixelmap-studio.exe')
const timeoutMs = Number(process.env.PIXELMAP_NATIVE_STARTUP_TIMEOUT_MS ?? 15_000)
const outputPath = process.env.PIXELMAP_NATIVE_BENCHMARK_OUTPUT

if (process.platform !== 'win32') {
  console.error('Native startup benchmark requires Windows.')
  process.exit(1)
}
if (!existsSync(executable)) {
  console.error('Native startup benchmark skipped: executable not found at ' + executable)
  console.error('Build the Tauri release first, then run npm run native:benchmark.')
  process.exit(1)
}

function processSnapshot(pid) {
  const script = '(Get-Process -Id ' + pid + ' -ErrorAction SilentlyContinue | Select-Object MainWindowHandle,WorkingSet64 | ConvertTo-Json -Compress)'
  const result = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], { encoding: 'utf8', windowsHide: true })
  if (result.status !== 0 || !result.stdout.trim()) return undefined
  try { return JSON.parse(result.stdout) } catch { return undefined }
}

const startedAt = performance.now()
const child = spawn(executable, [], { cwd: root, windowsHide: true, stdio: 'ignore' })
let snapshot
while (performance.now() - startedAt < timeoutMs) {
  snapshot = processSnapshot(child.pid)
  if (snapshot?.MainWindowHandle && Number(snapshot.MainWindowHandle) !== 0) break
  if (child.exitCode !== null) break
  await new Promise((resolvePromise) => setTimeout(resolvePromise, 100))
}

const startupMs = performance.now() - startedAt
const result = {
  executable,
  startupMs: Number(startupMs.toFixed(1)),
  workingSetBytes: Number(snapshot?.WorkingSet64 ?? 0),
  windowReady: Boolean(snapshot?.MainWindowHandle && Number(snapshot.MainWindowHandle) !== 0),
  timeoutMs,
  measuredAt: new Date().toISOString(),
}
if (outputPath) writeFileSync(resolve(outputPath), JSON.stringify(result, null, 2) + '\\n', 'utf8')
console.log(JSON.stringify(result, null, 2))

if (child.exitCode === null) child.kill()
if (!result.windowReady) process.exitCode = 1

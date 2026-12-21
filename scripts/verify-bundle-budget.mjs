import { readdirSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import process from 'node:process'
import { fileURLToPath, URL } from 'node:url'

/* global console */

const root = resolve(fileURLToPath(new URL('..', import.meta.url)))
const assetsDir = join(root, 'dist', 'assets')
const maxMainBytes = 350 * 1024
const requiredLazyChunks = ['StageView-', 'MaskView-', 'CanvasMapView-', 'DocumentsView-', 'AiAssistantView-', 'ProductLibraryView-']
const requiredWorkerChunks = ['screen-calculation.worker-', 'pixel-map.worker-']

function fail(message) {
  console.error('Bundle budget failed: ' + message)
  process.exitCode = 1
}

let files
try {
  files = readdirSync(assetsDir)
} catch {
  fail('dist/assets is missing; run npm run build first.')
  process.exit()
}

const main = files.find((file) => /^index-[^/]+\.js$/.test(file))
if (!main) fail('the main application JavaScript chunk is missing.')
else {
  const bytes = statSync(join(assetsDir, main)).size
  console.log('Main chunk: ' + main + ' (' + bytes + ' bytes; limit ' + maxMainBytes + ' bytes)')
  if (bytes > maxMainBytes) fail('main chunk exceeds ' + maxMainBytes + ' bytes.')
}

for (const prefix of requiredWorkerChunks) {
  if (!files.some((file) => file.startsWith(prefix))) fail("required worker chunk '" + prefix + "*' is missing.")
}
for (const prefix of requiredLazyChunks) {
  if (!files.some((file) => file.startsWith(prefix))) fail("required lazy chunk '" + prefix + "*' is missing.")
}

if (process.exitCode !== 1) console.log('Bundle budget passed: startup and deferred chunks are present.')

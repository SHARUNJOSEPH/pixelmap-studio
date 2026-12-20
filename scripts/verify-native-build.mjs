import { existsSync, readdirSync, statSync } from 'node:fs'
import { fileURLToPath, URL } from 'node:url'
import { join, resolve } from 'node:path'
import process from 'node:process'

/* global console */

const root = resolve(fileURLToPath(new URL('..', import.meta.url)))
const releaseDir = join(root, 'src-tauri', 'target', 'release')
const bundleDir = join(releaseDir, 'bundle')
const executable = join(releaseDir, 'pixelmap-studio.exe')

if (!existsSync(executable)) {
  console.error('Native verification failed: src-tauri/target/release/pixelmap-studio.exe is missing.')
  console.error('Run npx tauri info and install the MSVC toolchain and Windows SDK if the environment is incomplete.')
  process.exit(1)
}
if (statSync(executable).size === 0) {
  console.error('Native verification failed: the release executable is empty.')
  process.exit(1)
}

const bundles = existsSync(bundleDir) ? readdirSync(bundleDir, { recursive: true }) : []
if (bundles.length === 0) {
  console.error('Native verification failed: no installer or bundle artifacts were found.')
  process.exit(1)
}

console.log('Native build verified: ' + executable)
console.log('Bundle entries found: ' + bundles.length)

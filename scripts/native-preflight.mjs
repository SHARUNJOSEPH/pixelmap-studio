import { spawnSync } from 'node:child_process'
import process from 'node:process'
import { existsSync } from 'node:fs'

/* global console */

const commandExists = (command, args = ['--version']) => spawnSync(command, args, { stdio: 'ignore', shell: false }).status === 0
const installedMsvc = () => {
  if (process.platform !== 'win32') return false
  const roots = [process.env['ProgramFiles(x86)'], process.env.ProgramFiles].filter(Boolean)
  return roots.some((root) => existsSync(root + '\\Microsoft Visual Studio\\2022\\BuildTools\\VC\\Tools\\MSVC'))
    || commandExists('cl.exe', [])
}
const installedWindowsSdk = () => {
  if (process.platform !== 'win32') return false
  if (process.env.WindowsSdkDir || process.env.WindowsSdkVersion) return true
  const roots = [process.env['ProgramFiles(x86)'], process.env.ProgramFiles].filter(Boolean)
  return roots.some((root) => existsSync(root + '\\Windows Kits\\10\\bin'))
}
const installedRustTargets = () => {
  const result = spawnSync('rustup', ['target', 'list', '--installed'], { encoding: 'utf8', shell: false })
  return result.status === 0 ? result.stdout.split(/\r?\n/).map((value) => value.trim()).filter(Boolean) : []
}
const webView2Installed = () => {
  if (process.platform !== 'win32') return false
  const roots = [process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.LOCALAPPDATA].filter(Boolean)
  const knownPath = roots.some((root) => existsSync(root + '\\Microsoft\\EdgeWebView\\Application'))
  const registry = spawnSync('reg.exe', ['query', 'HKLM\\SOFTWARE\\WOW6432Node\\Microsoft\\EdgeUpdate\\Clients', '/s'], { encoding: 'utf8', shell: false })
  return knownPath || (registry.status === 0 && /WebView|Edge/i.test(registry.stdout))
}

const checks = [
  { label: 'Windows host', passed: process.platform === 'win32', fix: 'Run the Windows desktop build on Windows.' },
  { label: 'MSVC compiler (cl.exe)', passed: installedMsvc(), fix: 'Install Visual Studio Build Tools 2022 with Desktop development with C++.' },
  { label: 'Windows SDK environment', passed: installedWindowsSdk(), fix: 'Install a Windows 10/11 SDK and run from a Visual Studio developer shell.' },
  { label: 'Rust MSVC target', passed: installedRustTargets().includes('x86_64-pc-windows-msvc'), fix: 'Run rustup target add x86_64-pc-windows-msvc.' },
  { label: 'WebView2 runtime', passed: webView2Installed(), fix: 'Install the Microsoft WebView2 Runtime.' },
]

const failures = checks.filter((check) => !check.passed)
console.log('PixelMap Studio native preflight')
for (const check of checks) console.log((check.passed ? 'PASS' : 'FAIL') + '  ' + check.label)
if (failures.length) {
  console.error('\nNative build prerequisites are incomplete:')
  for (const failure of failures) console.error('- ' + failure.label + ': ' + failure.fix)
  process.exit(1)
}
console.log('Native preflight passed.')

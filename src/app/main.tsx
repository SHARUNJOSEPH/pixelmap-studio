import { createRoot } from 'react-dom/client'
import { AppShell } from './AppShell'
import { createBrowserProjectStorage } from '../infrastructure/storage/browser-storage'
import { loadRecentProjects } from '../infrastructure/storage/project-lifecycle'
import { createPerformanceMonitor, defaultPerformanceBudgets } from '../infrastructure/platform/performance-monitor'
import { initAnalytics } from '../infrastructure/platform/analytics'
import { useEffect, useState } from 'react'
import type { RecentProject } from '../infrastructure/storage/recent-projects'
import '../styles/tokens.css'

const root = document.getElementById('root')
if (!root) throw new Error('Missing application root')
const performanceMonitor = createPerformanceMonitor()

function readLocalRecentProjects(): RecentProject[] {
  try {
    const raw = globalThis.localStorage?.getItem('pixelmap-studio.recent.v1')
    if (!raw) return []
    const entries = JSON.parse(raw) as RecentProject[]
    return Array.isArray(entries) ? [...entries].sort((left, right) => right.updatedAt.localeCompare(left.updatedAt)) : []
  } catch { return [] }
}

function Bootstrap() {
  const [recentProjects, setRecentProjects] = useState<Awaited<ReturnType<typeof loadRecentProjects>>>(readLocalRecentProjects)
  useEffect(() => {
    let active = true
    initAnalytics()
    performanceMonitor.measureAsync(defaultPerformanceBudgets.homeColdStart, () => loadRecentProjects(createBrowserProjectStorage())).then(({ value, event }) => {
      if (active) setRecentProjects(value)
      document.documentElement.dataset.homeColdStartMs = event.durationMs.toFixed(1)
      document.documentElement.dataset.homeColdStartBudget = event.passed ? 'pass' : 'fail'
    }).catch(() => undefined)
    return () => { active = false }
  }, [])
  return <AppShell recentProjects={recentProjects} />
}

createRoot(root).render(<Bootstrap />)

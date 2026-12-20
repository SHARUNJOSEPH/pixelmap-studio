import { useMemo, useState, type ReactNode } from 'react'

type VirtualPanelGridProps = { columns: number; rows: number; className: string; cell: (index: number) => ReactNode }
const rowHeight = 64
const viewportHeight = 620
const overscanRows = 2

export function VirtualPanelGrid({ columns, rows, className, cell }: VirtualPanelGridProps) {
  const total = columns * rows
  const [scrollTop, setScrollTop] = useState(0)
  const virtualize = typeof window !== 'undefined' && total > 400
  const startRow = virtualize ? Math.max(0, Math.floor(scrollTop / rowHeight) - overscanRows) : 0
  const endRow = virtualize ? Math.min(rows, Math.ceil((scrollTop + viewportHeight) / rowHeight) + overscanRows) : rows
  const indexes = useMemo(() => { const values: number[] = []; for (let row = startRow; row < endRow; row += 1) for (let column = 0; column < columns; column += 1) values.push(row * columns + column); return values }, [columns, endRow, startRow])
  return <div className={className + (virtualize ? ' is-virtualized' : '')} style={{ gridTemplateColumns: 'repeat(' + columns + ', minmax(36px, 1fr))', height: virtualize ? `min(${viewportHeight}px, 60vh)` : undefined, maxHeight: virtualize ? viewportHeight : undefined, overflow: virtualize ? 'auto' : undefined }} onScroll={virtualize ? (event) => setScrollTop(event.currentTarget.scrollTop) : undefined} aria-label={virtualize ? 'Large panel grid; scroll to inspect all cabinets' : undefined}>{virtualize && <div className="virtual-grid-spacer" style={{ gridColumn: '1 / -1', height: startRow * rowHeight }} aria-hidden="true" />}{indexes.map((index) => cell(index))}{virtualize && <div className="virtual-grid-spacer" style={{ gridColumn: '1 / -1', height: Math.max(0, (rows - endRow) * rowHeight) }} aria-hidden="true" />}</div>
}

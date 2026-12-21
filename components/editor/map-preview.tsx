"use client"

import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from "react"
import type { Item, Trail } from "@/app/editor/types"
import { GRAPH_COLORS, parseGraphColors } from "@/app/editor/graph-colors"
import { cn } from "@/lib/utils"

interface MapPreviewProps {
  trails: Trail[]
  items: Record<string, Item>
  references: Record<string, string[]>
  graphColors?: string | null
  activeTrailId?: string
  selectedItemId?: string
  onSelectItem?: (item: Item) => void
}

type Card = { key: string; itemId: string; column: number; row: number; x: number; y: number }
type Layout = { laneWidth: number; cardWidth: number; cardHeight: number; laneHeight: number }

const LANE_GAP = 10
const LANE_INSET = 5
const CARD_GAP = 6
const MIN_LANE_WIDTH = 60
const MIN_CARD_HEIGHT = 22

const fade = (direction: "right" | "bottom", active: boolean) =>
  active ? `linear-gradient(to ${direction}, transparent, var(--foreground) 16px, var(--foreground) calc(100% - 16px), transparent)` : "linear-gradient(var(--foreground), var(--foreground))"

const laneX = (layout: Layout, column: number) => column * (layout.laneWidth + LANE_GAP)

function link(layout: Layout, source: Card, target: Card) {
  const sourceY = source.y + layout.cardHeight / 2
  const targetY = target.y + layout.cardHeight / 2
  if (source.column === target.column) {
    const x = source.x + layout.cardWidth
    const bend = x + LANE_INSET + LANE_GAP / 2
    return `M ${x} ${sourceY} C ${bend} ${sourceY} ${bend} ${targetY} ${x} ${targetY}`
  }
  const [from, to] = source.column < target.column ? [source.x + layout.cardWidth, target.x] : [source.x, target.x + layout.cardWidth]
  const bend = (from + to) / 2
  return `M ${from} ${sourceY} C ${bend} ${sourceY} ${bend} ${targetY} ${to} ${targetY}`
}

export function MapPreview({ trails, items, references, graphColors, activeTrailId, selectedItemId, onSelectItem }: MapPreviewProps) {
  const arrow = useId()
  const container = useRef<HTMLDivElement | null>(null)
  const [box, setBox] = useState<{ width: number; height: number } | null>(null)
  const measure = useCallback((element: HTMLDivElement | null) => {
    container.current = element
    if (!element) return
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      setBox(previous => previous?.width === width && previous.height === height ? previous : { width, height })
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  const colors = parseGraphColors(graphColors)
  const lanes = trails.map(trail => ({ trailId: trail.id, ids: trail.itemIds.filter(id => items[id]) }))
  const filed = new Set(lanes.flatMap(lane => lane.ids))
  const loose = Object.keys(items).filter(id => !filed.has(id))
  if (loose.length) lanes.push({ trailId: "", ids: loose })
  const colorOf = (color: string | undefined) => GRAPH_COLORS.find(candidate => candidate === color)

  const rows = Math.max(3, ...lanes.map(lane => lane.ids.length))
  const boxWidth = box?.width ?? 0, boxHeight = box?.height ?? 0
  const laneWidth = Math.max(MIN_LANE_WIDTH, (boxWidth - Math.max(0, lanes.length - 1) * LANE_GAP) / Math.max(1, lanes.length))
  const cardHeight = Math.max(MIN_CARD_HEIGHT, (boxHeight - LANE_INSET * 2 - (rows - 1) * CARD_GAP) / rows)
  const laneHeight = Math.max(boxHeight, LANE_INSET * 2 + rows * cardHeight + (rows - 1) * CARD_GAP)
  const layout = { laneWidth, cardWidth: laneWidth - LANE_INSET * 2, cardHeight, laneHeight }
  const width = lanes.length * laneWidth + Math.max(0, lanes.length - 1) * LANE_GAP

  const appearances = new Map<string, Card[]>()
  lanes.forEach((lane, column) => lane.ids.forEach((itemId, row) => {
    const card = { key: `${lane.trailId || "loose"}:${itemId}`, itemId, column, row, x: laneX(layout, column) + LANE_INSET, y: LANE_INSET + row * (cardHeight + CARD_GAP) }
    appearances.set(itemId, [...(appearances.get(itemId) ?? []), card])
  }))
  const shared = [...appearances.values()].flatMap(copies => copies.slice(1).map((copy, index) => [copies[index], copy] as const))
  const seen = new Set<string>()
  const connections = Object.entries(references).flatMap(([sourceId, targetIds]) => targetIds.flatMap(targetId => {
    const pair = [sourceId, targetId].sort().join(":")
    const sources = appearances.get(sourceId), targets = appearances.get(targetId)
    if (sourceId === targetId || seen.has(pair) || !sources || !targets) return []
    seen.add(pair)
    const [closest] = sources.flatMap(source => targets.map(target => ({ source, target, distance: Math.abs(source.column - target.column) * 3 + Math.abs(source.row - target.row) })))
      .sort((a, b) => a.distance - b.distance)
    return [{ pair, ...closest }]
  }))

  const focus = [...appearances.values()].flat().find(card => card.itemId === selectedItemId && (!activeTrailId || lanes[card.column].trailId === activeTrailId))
  const focusKey = focus?.key
  const focusX = focus ? focus.x + layout.cardWidth / 2 : 0
  const focusY = focus ? focus.y + cardHeight / 2 : 0
  useEffect(() => {
    const element = container.current
    if (!element || !focusKey) return
    element.scrollLeft = focusX - element.clientWidth / 2
    element.scrollTop = focusY - element.clientHeight / 2
  }, [focusKey, focusX, focusY])
  const drag = useRef<{ x: number; y: number; left: number; top: number; moved: boolean } | null>(null)
  const dragged = useRef(false)
  const overflowX = !!box && width > box.width
  const overflowY = !!box && laneHeight > box.height
  const pannable = overflowX || overflowY
  const mask = `${fade("right", overflowX)}, ${fade("bottom", overflowY)}`
  const startPan = (event: PointerEvent<HTMLDivElement>) => {
    if (!pannable || event.pointerType === "touch" || event.button !== 0) return
    drag.current = { x: event.clientX, y: event.clientY, left: event.currentTarget.scrollLeft, top: event.currentTarget.scrollTop, moved: false }
  }
  const pan = (event: PointerEvent<HTMLDivElement>) => {
    const start = drag.current
    if (!start) return
    const dx = event.clientX - start.x, dy = event.clientY - start.y
    if (!start.moved && Math.hypot(dx, dy) < 4) return
    if (!start.moved) event.currentTarget.setPointerCapture(event.pointerId)
    start.moved = true
    event.currentTarget.scrollLeft = start.left - dx
    event.currentTarget.scrollTop = start.top - dy
  }
  const endPan = () => {
    dragged.current = !!drag.current?.moved
    drag.current = null
  }
  const open = (event: KeyboardEvent, itemId: string) => {
    if (event.key !== "Enter" && event.key !== " ") return
    event.preventDefault()
    onSelectItem?.(items[itemId])
  }

  return (
    <div ref={measure} onPointerDown={startPan} onPointerMove={pan} onPointerUp={endPan} onPointerCancel={endPan}
      onClickCapture={event => { if (dragged.current) { event.stopPropagation(); dragged.current = false } }}
      className={cn("flex h-full overflow-auto overscroll-contain bg-popover p-1.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden", pannable && "cursor-grab select-none active:cursor-grabbing", !onSelectItem && "pointer-events-none select-none")} style={{ backgroundImage: "radial-gradient(var(--border) 1px, transparent 0)", backgroundSize: "10px 10px",
        ...pannable && { maskImage: mask, WebkitMaskImage: mask, maskComposite: "intersect", WebkitMaskComposite: "source-in" } }}>
      {box && <svg role="group" aria-label="Map preview" width={width} height={laneHeight} overflow="visible" className="mx-auto shrink-0">
        <defs>
          <marker id={arrow} viewBox="0 0 6 6" refX="5" refY="3" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
            <path d="M 0 0 L 6 3 L 0 6 z" className="fill-primary" />
          </marker>
        </defs>
        {lanes.map((lane, column) => {
          const laneColor = colorOf(colors.trails[lane.trailId])
          return <rect key={lane.trailId || "loose"} x={laneX(layout, column) + 0.5} y={0.5} width={laneWidth - 1} height={laneHeight - 1} rx={2} className="fill-muted/20 stroke-border" strokeWidth={1}
            style={laneColor ? { fill: `color-mix(in srgb, var(--ed-${laneColor}) 12%, var(--popover))` } : undefined} />
        })}
        {shared.map(([source, target]) => <path key={`shared:${target.key}`} d={link(layout, source, target)} fill="none" stroke="var(--ed-purple)" strokeWidth={1} strokeDasharray="1.5 3" strokeLinecap="round" opacity={0.75} />)}
        {connections.map(({ pair, source, target }) => <path key={pair} d={link(layout, source, target)} fill="none" className="stroke-primary" strokeWidth={1} opacity={0.7} markerEnd={`url(#${arrow})`} />)}
        {[...appearances.values()].flat().map(card => {
          const lane = lanes[card.column]
          const cardColor = colorOf(colors.items[card.itemId])
          const selected = card.itemId === selectedItemId && (!activeTrailId || activeTrailId === lane.trailId)
          const isShared = (appearances.get(card.itemId)?.length ?? 0) > 1
          return (
            <g key={card.key} {...onSelectItem && { role: "button", tabIndex: 0, "aria-label": `Open note: ${items[card.itemId].title || "Untitled note"}`, "aria-current": selected || undefined,
              onClick: () => onSelectItem(items[card.itemId]), onKeyDown: (event: KeyboardEvent) => open(event, card.itemId) }} className={cn("group outline-none", onSelectItem && "cursor-pointer")}>
              <rect x={card.x + 0.5} y={card.y + 0.5} width={layout.cardWidth - 1} height={cardHeight - 1} rx={2} strokeWidth={selected ? 1.5 : 1}
                className={cn("fill-card", onSelectItem && "group-hover:stroke-primary group-focus-visible:stroke-primary", selected ? "stroke-primary" : isShared ? "stroke-[var(--ed-purple)]" : "stroke-border")}
                style={cardColor ? { fill: `color-mix(in srgb, var(--ed-${cardColor}) 16%, var(--card))` } : undefined} />
              <rect x={card.x + 7} y={card.y + cardHeight / 2 - 5} width={(layout.cardWidth - 14) * 0.6} height={4} rx={2} className="fill-foreground/60" />
              <rect x={card.x + 7} y={card.y + cardHeight / 2 + 3} width={(layout.cardWidth - 14) * 0.8} height={2} rx={1} className="fill-muted-foreground/40" />
            </g>
          )
        })}
      </svg>}
    </div>
  )
}

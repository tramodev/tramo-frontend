"use client"

import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent } from "react"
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

const PAD = 6
const LANE_WIDTH = 64
const LANE_GAP = 18
const LANE_INSET = 4
const CARD_HEIGHT = 26
const CARD_GAP = 10
const CARD_WIDTH = LANE_WIDTH - LANE_INSET * 2
const MIN_SCALE = 0.85
const MAX_SCALE = 1.25

const laneX = (column: number) => PAD + column * (LANE_WIDTH + LANE_GAP)
const middle = (card: Card) => card.y + CARD_HEIGHT / 2

function link(source: Card, target: Card) {
  if (source.column === target.column) {
    const x = source.x + CARD_WIDTH
    const bend = x + LANE_INSET + LANE_GAP / 2
    return `M ${x} ${middle(source)} C ${bend} ${middle(source)} ${bend} ${middle(target)} ${x} ${middle(target)}`
  }
  const [from, to] = source.column < target.column ? [source.x + CARD_WIDTH, target.x] : [source.x, target.x + CARD_WIDTH]
  const bend = (from + to) / 2
  return `M ${from} ${middle(source)} C ${bend} ${middle(source)} ${bend} ${middle(target)} ${to} ${middle(target)}`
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

  const appearances = new Map<string, Card[]>()
  lanes.forEach((lane, column) => lane.ids.forEach((itemId, row) => {
    const card = { key: `${lane.trailId || "loose"}:${itemId}`, itemId, column, row, x: laneX(column) + LANE_INSET, y: PAD + LANE_INSET + row * (CARD_HEIGHT + CARD_GAP) }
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

  const rows = Math.max(1, ...lanes.map(lane => lane.ids.length))
  const laneHeight = LANE_INSET * 2 + rows * CARD_HEIGHT + (rows - 1) * CARD_GAP
  const width = PAD * 2 + Math.max(1, lanes.length) * LANE_WIDTH + Math.max(0, lanes.length - 1) * LANE_GAP
  const height = PAD * 2 + laneHeight
  const scale = box ? Math.min(MAX_SCALE, Math.max(MIN_SCALE, Math.min(box.width / width, box.height / height))) : 1
  const focus = [...appearances.values()].flat().find(card => card.itemId === selectedItemId && (!activeTrailId || lanes[card.column].trailId === activeTrailId))
  const focusKey = focus?.key
  const focusX = focus ? (focus.x + CARD_WIDTH / 2) * scale : 0
  const focusY = focus ? middle(focus) * scale : 0
  useEffect(() => {
    const element = container.current
    if (!element || !focusKey) return
    element.scrollLeft = focusX - element.clientWidth / 2
    element.scrollTop = focusY - element.clientHeight / 2
  }, [focusKey, focusX, focusY])
  const open = (event: KeyboardEvent, itemId: string) => {
    if (event.key !== "Enter" && event.key !== " ") return
    event.preventDefault()
    onSelectItem?.(items[itemId])
  }

  return (
    <div ref={measure} className="flex h-full overflow-auto bg-popover p-1.5" style={{ backgroundImage: "radial-gradient(var(--border) 1px, transparent 0)", backgroundSize: "10px 10px" }}>
      <svg role="group" aria-label="Map preview" viewBox={`0 0 ${width} ${height}`} width={width * scale} height={height * scale} className="mx-auto shrink-0">
        <defs>
          <marker id={arrow} viewBox="0 0 6 6" refX="5" refY="3" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
            <path d="M 0 0 L 6 3 L 0 6 z" className="fill-primary" />
          </marker>
        </defs>
        {lanes.map((lane, column) => {
          const laneColor = colorOf(colors.trails[lane.trailId])
          return <rect key={lane.trailId || "loose"} x={laneX(column)} y={PAD} width={LANE_WIDTH} height={laneHeight} rx={2} className="fill-muted/20 stroke-border" strokeWidth={0.75}
            style={laneColor ? { fill: `color-mix(in srgb, var(--ed-${laneColor}) 12%, var(--popover))` } : undefined} />
        })}
        {shared.map(([source, target]) => <path key={`shared:${target.key}`} d={link(source, target)} fill="none" stroke="var(--ed-purple)" strokeWidth={1} strokeDasharray="1.5 3" strokeLinecap="round" opacity={0.75} />)}
        {connections.map(({ pair, source, target }) => <path key={pair} d={link(source, target)} fill="none" className="stroke-primary" strokeWidth={1} opacity={0.7} markerEnd={`url(#${arrow})`} />)}
        {[...appearances.values()].flat().map(card => {
          const lane = lanes[card.column]
          const cardColor = colorOf(colors.items[card.itemId])
          const selected = card.itemId === selectedItemId && (!activeTrailId || activeTrailId === lane.trailId)
          const isShared = (appearances.get(card.itemId)?.length ?? 0) > 1
          return (
            <g key={card.key} {...onSelectItem && { role: "button", tabIndex: 0, "aria-label": `Open note: ${items[card.itemId].title || "Untitled note"}`, "aria-current": selected || undefined,
              onClick: () => onSelectItem(items[card.itemId]), onKeyDown: (event: KeyboardEvent) => open(event, card.itemId) }} className={cn("group outline-none", onSelectItem && "cursor-pointer")}>
              <rect x={card.x} y={card.y} width={CARD_WIDTH} height={CARD_HEIGHT} rx={2} strokeWidth={selected ? 1.25 : 0.75}
                className={cn("fill-card group-hover:stroke-primary group-focus-visible:stroke-primary", selected ? "stroke-primary" : isShared ? "stroke-[var(--ed-purple)]" : "stroke-border")}
                style={cardColor ? { fill: `color-mix(in srgb, var(--ed-${cardColor}) 16%, var(--card))` } : undefined} />
              <rect x={card.x + 6} y={card.y + 8} width={CARD_WIDTH * 0.6 - 6} height={4} rx={2} className="fill-foreground/60" />
              <rect x={card.x + 6} y={card.y + 16} width={CARD_WIDTH * 0.8 - 6} height={2.5} rx={1.25} className="fill-muted-foreground/40" />
            </g>
          )
        })}
      </svg>
    </div>
  )
}

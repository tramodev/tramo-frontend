"use client"

import type { Item, Trail } from "@/app/editor/types"
import { GRAPH_COLORS, parseGraphColors } from "@/app/editor/graph-colors"
import { cn } from "@/lib/utils"

interface MapPreviewProps {
  trails: Trail[]
  items: Record<string, Item>
  graphColors?: string | null
  activeTrailId?: string
  selectedItemId?: string
  onSelectItem: (item: Item) => void
}

export function MapPreview({ trails, items, graphColors, activeTrailId, selectedItemId, onSelectItem }: MapPreviewProps) {
  const colors = parseGraphColors(graphColors)
  const lanes = trails.map(trail => ({ trailId: trail.id, ids: trail.itemIds.filter(id => items[id]) }))
  const filed = new Set(lanes.flatMap(lane => lane.ids))
  const loose = Object.keys(items).filter(id => !filed.has(id))
  if (loose.length) lanes.push({ trailId: "", ids: loose })
  const counts = new Map<string, number>()
  lanes.forEach(lane => lane.ids.forEach(id => counts.set(id, (counts.get(id) ?? 0) + 1)))
  const colorOf = (color: string | undefined) => GRAPH_COLORS.find(candidate => candidate === color)

  return (
    <div
      role="group"
      aria-label="Map preview"
      className="flex h-full gap-1.5 overflow-hidden bg-popover p-1.5"
      style={{ backgroundImage: "radial-gradient(var(--border) 1px, transparent 0)", backgroundSize: "10px 10px" }}
    >
      {lanes.map(lane => {
        const laneColor = colorOf(colors.trails[lane.trailId])
        return (
          <div key={lane.trailId || "loose"} className="flex min-w-10 flex-1 flex-col gap-1 overflow-hidden rounded-[2px] border border-border bg-muted/20 p-1"
            style={laneColor ? { background: `color-mix(in srgb, var(--ed-${laneColor}) 12%, var(--popover))` } : undefined}>
            {lane.ids.map(id => {
              const cardColor = colorOf(colors.items[id])
              const selected = id === selectedItemId && (!activeTrailId || activeTrailId === lane.trailId)
              return (
                <button key={id} type="button" aria-label={`Open note: ${items[id].title || "Untitled note"}`} aria-current={selected || undefined} onClick={() => onSelectItem(items[id])}
                  className={cn("flex h-5 shrink-0 cursor-pointer flex-col justify-center gap-1 rounded-[2px] border bg-card px-1.5 hover:border-primary",
                    selected ? "border-primary" : (counts.get(id) ?? 0) > 1 ? "border-[var(--ed-purple)]" : "border-border")}
                  style={cardColor ? { background: `color-mix(in srgb, var(--ed-${cardColor}) 16%, var(--card))` } : undefined}>
                  <span className="h-1 w-3/5 rounded-full bg-foreground/60" />
                  <span className="h-0.5 w-4/5 rounded-full bg-muted-foreground/40" />
                </button>
              )
            })}
          </div>
        )
      })}
    </div>
  )
}

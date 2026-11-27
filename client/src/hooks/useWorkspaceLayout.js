import { useState, useCallback, useEffect } from 'react'

/**
 * Sanitize and merge any persisted layout against known panel IDs so stale
 * localStorage snapshots can never duplicate or drop a panel.
 */
function normalizeLayout(raw, defaultLayout, allPanelIds) {
  const safe = raw && typeof raw === 'object' ? raw : {}
  const srcZones = safe.zones && typeof safe.zones === 'object' ? safe.zones : {}
  const seen = new Set()
  const nextZones = {}

  for (const zoneName of Object.keys(defaultLayout.zones)) {
    const arr = Array.isArray(srcZones[zoneName]) ? srcZones[zoneName] : defaultLayout.zones[zoneName]
    nextZones[zoneName] = []
    for (const id of arr) {
      if (allPanelIds.includes(id) && !seen.has(id)) {
        seen.add(id)
        nextZones[zoneName].push(id)
      }
    }
  }

  for (const id of allPanelIds) {
    if (!seen.has(id)) {
      const fallbackZone =
        Object.keys(defaultLayout.zones).find((z) => defaultLayout.zones[z].includes(id)) ||
        Object.keys(defaultLayout.zones)[0]
      nextZones[fallbackZone].push(id)
      seen.add(id)
    }
  }

  const heights = {}
  if (safe.heights && typeof safe.heights === 'object') {
    for (const id of allPanelIds) {
      const h = Number(safe.heights[id])
      if (Number.isFinite(h) && h >= 120 && h <= 1100) {
        heights[id] = Math.round(h)
      }
    }
  }

  const splitRaw = Number(safe.splitPct)
  const splitPct = Number.isFinite(splitRaw) ? splitRaw : defaultLayout.splitPct

  return { zones: nextZones, splitPct, heights }
}

/**
 * Manages persisted zone ordering, column split ratio, and individual panel heights.
 */
export function useWorkspaceLayout(storageKey, defaultLayout, allPanelIds, splitBounds = [26, 76]) {
  const [layout, setLayout] = useState(() => {
    try {
      const saved = window.localStorage.getItem(storageKey)
      if (!saved) return defaultLayout
      return normalizeLayout(JSON.parse(saved), defaultLayout, allPanelIds)
    } catch {
      return defaultLayout
    }
  })

  useEffect(() => {
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(layout))
    } catch {
      // Ignore storage quota errors
    }
  }, [storageKey, layout])

  const movePanel = useCallback(
    (panelId, targetZone, beforePanelId = null) => {
      if (!allPanelIds.includes(panelId)) return
      setLayout((prev) => {
        if (!prev.zones[targetZone]) return prev
        const nextZones = {}
        for (const [z, list] of Object.entries(prev.zones)) {
          nextZones[z] = list.filter((id) => id !== panelId)
        }
        const dest = [...nextZones[targetZone]]
        if (beforePanelId && dest.includes(beforePanelId)) {
          const idx = dest.indexOf(beforePanelId)
          dest.splice(idx, 0, panelId)
        } else {
          dest.push(panelId)
        }
        nextZones[targetZone] = dest
        return { ...prev, zones: nextZones }
      })
    },
    [allPanelIds],
  )

  const setSplitPct = useCallback(
    (nextOrUpdater) => {
      setLayout((prev) => {
        const raw =
          typeof nextOrUpdater === 'function' ? nextOrUpdater(prev.splitPct) : nextOrUpdater
        const clamped = Math.min(splitBounds[1], Math.max(splitBounds[0], Math.round(raw * 10) / 10))
        return { ...prev, splitPct: clamped }
      })
    },
    [splitBounds],
  )

  const setPanelHeight = useCallback((panelId, heightPx) => {
    setLayout((prev) => {
      const nextHeights = { ...prev.heights }
      if (heightPx == null) {
        delete nextHeights[panelId]
      } else {
        nextHeights[panelId] = Math.min(1000, Math.max(130, Math.round(heightPx)))
      }
      return { ...prev, heights: nextHeights }
    })
  }, [])

  const resetLayout = useCallback(() => {
    setLayout(defaultLayout)
  }, [defaultLayout])

  const isCustomized =
    Math.abs(layout.splitPct - defaultLayout.splitPct) > 0.2 ||
    Object.keys(layout.heights || {}).length > 0 ||
    JSON.stringify(layout.zones) !== JSON.stringify(defaultLayout.zones)

  return {
    layout,
    movePanel,
    setSplitPct,
    setPanelHeight,
    resetLayout,
    isCustomized,
  }
}

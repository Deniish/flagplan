import { useState, useRef, useCallback, useEffect } from 'react'
import { IconGrip, IconReset } from './Icons'

/**
 * Vertical splitter handle usable both for the main sidebar width and split columns.
 */
export function ResizeSplitter({
  ariaLabel,
  onDragDelta,
  onReset,
  className = '',
  barClassName = '',
}) {
  const [isDragging, setIsDragging] = useState(false)
  const lastXRef = useRef(0)
  const onDragDeltaRef = useRef(onDragDelta)

  useEffect(() => {
    onDragDeltaRef.current = onDragDelta
  }, [onDragDelta])

  const handlePointerDown = (e) => {
    e.preventDefault()
    lastXRef.current = e.clientX
    setIsDragging(true)
    document.body.classList.add('select-none')

    const onMove = (moveEvent) => {
      const dx = moveEvent.clientX - lastXRef.current
      lastXRef.current = moveEvent.clientX
      if (dx !== 0) onDragDeltaRef.current(dx)
    }

    const onUp = () => {
      setIsDragging(false)
      document.body.classList.remove('select-none')
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
    }

    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
  }

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={ariaLabel}
      tabIndex={0}
      title="Drag to resize · Double-click to reset"
      onPointerDown={handlePointerDown}
      onDoubleClick={onReset}
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft') {
          e.preventDefault()
          onDragDelta(-16)
        } else if (e.key === 'ArrowRight') {
          e.preventDefault()
          onDragDelta(16)
        }
      }}
      className={`group relative z-20 flex shrink-0 cursor-col-resize items-center justify-center ${className}`}
    >
      <div
        className={`h-full w-px transition-colors duration-150 ${
          isDragging
            ? 'w-[2px] bg-[var(--accent)]'
            : 'bg-transparent group-hover:bg-[var(--accent)]/70'
        } ${barClassName}`}
      />
      <div
        className={`pointer-events-none absolute top-1/2 flex h-9 w-2 -translate-y-1/2 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-panel)] transition-opacity duration-150 ${
          isDragging ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
        }`}
      >
        <span className="h-4 w-0.5 rounded-full bg-[var(--text-tertiary)]" />
      </div>
    </div>
  )
}

/**
 * Unified draggable & vertically resizable panel shell.
 * Pointer-based dragging starts strictly from the header/grip bar so inputs, sliders,
 * and canvases inside remain 100% responsive.
 */
export function DraggablePanel({
  panelId,
  zoneId,
  title,
  subtitle,
  headerRight,
  height = null,
  minHeight = 130,
  onResizeHeight,
  onResetHeight,
  isBeingDragged = false,
  dropIndicator = null, // 'before' | 'after' | null
  onStartHeaderDrag,
  registerPanelRef,
  children,
}) {
  const panelRef = useRef(null)
  const [isResizing, setIsResizing] = useState(false)

  useEffect(() => {
    registerPanelRef(panelId, panelRef.current)
    return () => registerPanelRef(panelId, null)
  }, [panelId, registerPanelRef])

  const handleHeightPointerDown = (e) => {
    e.preventDefault()
    e.stopPropagation()
    const currentH = panelRef.current?.getBoundingClientRect().height || minHeight
    const startY = e.clientY
    setIsResizing(true)
    document.body.classList.add('select-none')

    const onMove = (moveEvent) => {
      const nextH = Math.max(minHeight, currentH + (moveEvent.clientY - startY))
      onResizeHeight(panelId, nextH)
    }

    const onUp = () => {
      setIsResizing(false)
      document.body.classList.remove('select-none')
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
    }

    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
  }

  const handleHeaderPointerDown = (e) => {
    if (e.button !== 0) return
    if (e.target.closest('[data-no-drag="true"]')) return
    const rect = panelRef.current?.getBoundingClientRect()
    if (!rect) return
    onStartHeaderDrag(e, {
      panelId,
      zoneId,
      title,
      rect,
    })
  }

  return (
    <div className="relative">
      {dropIndicator === 'before' && (
        <div
          aria-hidden="true"
          className="mb-2 h-1 rounded-full border border-[var(--accent)] bg-[var(--accent)]/80"
        />
      )}

      <section
        ref={panelRef}
        style={height ? { height: `${height}px` } : undefined}
        className={`mac-panel relative flex flex-col overflow-hidden transition-all duration-150 ${
          isBeingDragged ? 'opacity-40 ring-1 ring-dashed ring-[var(--border-strong)]' : ''
        } ${
          dropIndicator
            ? 'ring-1 ring-[var(--accent)] border-[var(--accent)]'
            : ''
        }`}
      >
        {/* Full header title region is easily grabbable */}
        <div
          onPointerDown={handleHeaderPointerDown}
          title="Drag header to move panel"
          className="flex shrink-0 cursor-grab items-center justify-between gap-2 border-b border-[var(--border-hairline)] px-4 py-2.5 select-none active:cursor-grabbing"
        >
          <div className="flex min-w-0 items-center gap-2">
            <span
              className="-ml-1 flex h-6 w-5 shrink-0 items-center justify-center rounded-md text-[var(--text-tertiary)]"
              aria-hidden="true"
            >
              <IconGrip className="h-3.5 w-3.5" />
            </span>

            <div className="min-w-0">
              <h3 className="truncate text-[13px] font-semibold text-[var(--text-primary)]">
                {title}
              </h3>
              {subtitle && (
                <p className="truncate font-mono text-[11px] text-[var(--text-tertiary)]">
                  {subtitle}
                </p>
              )}
            </div>
          </div>

          <div
            data-no-drag="true"
            className="flex shrink-0 cursor-default items-center gap-1.5"
          >
            {height && (
              <button
                type="button"
                onClick={() => onResetHeight(panelId)}
                title="Reset panel height"
                aria-label={`Reset height of ${title}`}
                className="rounded-md px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-tertiary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              >
                Auto
              </button>
            )}
            {headerRight}
          </div>
        </div>

        {/* Flex column body so children scale dynamically to fill resized height/width */}
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-4">{children}</div>

        {/* Bottom Edge Vertical Resize Handle */}
        <div
          role="separator"
          aria-orientation="horizontal"
          aria-label={`Resize ${title} height`}
          title="Drag edge to resize height · Double-click for auto"
          onPointerDown={handleHeightPointerDown}
          onDoubleClick={() => onResetHeight(panelId)}
          className="group relative flex h-3 shrink-0 cursor-ns-resize items-center justify-center border-t border-transparent hover:border-[var(--border-hairline)]"
        >
          <span
            className={`h-0.5 w-12 rounded-full transition-colors duration-150 ${
              isResizing
                ? 'bg-[var(--accent)]'
                : 'bg-[var(--border-strong)]/70 group-hover:bg-[var(--accent)]'
            }`}
          />
        </div>
      </section>

      {dropIndicator === 'after' && (
        <div
          aria-hidden="true"
          className="mt-2 h-1 rounded-full border border-[var(--accent)] bg-[var(--accent)]/80"
        />
      )}
    </div>
  )
}

/**
 * Pointer-driven drag-and-drop split workspace with stretched full-height drop columns,
 * thin blue droppable highlights, and light red invalid-drop border feedback on the floating card.
 */
export function WorkspaceColumns({
  layout,
  onSetSplitPct,
  onResetSplitPct,
  onMovePanel,
  onResizeHeight,
  onResetHeight,
  renderPanelMeta,
  onResetAll,
  isCustomized,
  hideEmptyTopWhenIdle = false,
}) {
  const containerRef = useRef(null)
  const zoneRefs = useRef({ top: null, left: null, right: null })
  const panelRefs = useRef({})
  const layoutRef = useRef(layout)

  useEffect(() => {
    layoutRef.current = layout
  }, [layout])

  const [dragSession, setDragSession] = useState(null)

  const registerPanelRef = useCallback((panelId, el) => {
    if (el) panelRefs.current[panelId] = el
    else delete panelRefs.current[panelId]
  }, [])

  const computeDropTarget = useCallback((x, y, draggingId, sourceZone, sourceIndex) => {
    const curLayout = layoutRef.current
    const zoneNames = ['top', 'left', 'right']

    let matchedZone = null
    for (const z of zoneNames) {
      const el = zoneRefs.current[z]
      if (!el) continue
      const rect = el.getBoundingClientRect()
      if (rect.width === 0 || rect.height === 0) continue
      if (x >= rect.left - 4 && x <= rect.right + 4 && y >= rect.top - 4 && y <= rect.bottom + 4) {
        matchedZone = z
        break
      }
    }

    if (!matchedZone) {
      return { zone: null, beforePanelId: null, afterPanelId: null, isValid: false }
    }

    const otherIds = (curLayout.zones[matchedZone] || []).filter((id) => id !== draggingId)
    let beforePanelId = null
    let afterPanelId = null
    let insertIdx = otherIds.length

    for (let i = 0; i < otherIds.length; i++) {
      const id = otherIds[i]
      const el = panelRefs.current[id]
      if (!el) continue
      const rect = el.getBoundingClientRect()
      const midY = rect.top + rect.height / 2
      if (y < midY) {
        beforePanelId = id
        insertIdx = i
        break
      }
      afterPanelId = id
    }

    const isNoOp = matchedZone === sourceZone && insertIdx === sourceIndex
    return {
      zone: matchedZone,
      beforePanelId,
      afterPanelId: beforePanelId ? null : afterPanelId,
      isValid: !isNoOp,
    }
  }, [])

  const handleStartHeaderDrag = useCallback(
    (downEvent, { panelId, zoneId, title, rect }) => {
      const startX = downEvent.clientX
      const startY = downEvent.clientY
      const offsetX = Math.min(280, Math.max(16, startX - rect.left))
      const offsetY = Math.min(28, Math.max(10, startY - rect.top))
      const sourceList = layoutRef.current.zones[zoneId] || []
      const sourceIndex = sourceList.indexOf(panelId)

      let active = false

      const onMove = (moveEvent) => {
        const dx = moveEvent.clientX - startX
        const dy = moveEvent.clientY - startY
        if (!active && Math.hypot(dx, dy) < 5) return

        if (!active) {
          active = true
          document.body.classList.add('select-none')
        }

        const target = computeDropTarget(
          moveEvent.clientX,
          moveEvent.clientY,
          panelId,
          zoneId,
          sourceIndex,
        )

        setDragSession({
          panelId,
          sourceZone: zoneId,
          sourceIndex,
          title,
          pointerX: moveEvent.clientX,
          pointerY: moveEvent.clientY,
          offsetX,
          offsetY,
          cardWidth: rect.width,
          target,
        })
      }

      const onUp = (upEvent) => {
        window.removeEventListener('pointermove', onMove)
        window.removeEventListener('pointerup', onUp)
        document.body.classList.remove('select-none')

        if (active) {
          const finalTarget = computeDropTarget(
            upEvent.clientX,
            upEvent.clientY,
            panelId,
            zoneId,
            sourceIndex,
          )
          if (finalTarget.isValid && finalTarget.zone) {
            onMovePanel(panelId, finalTarget.zone, finalTarget.beforePanelId)
          }
        }
        setDragSession(null)
      }

      window.addEventListener('pointermove', onMove)
      window.addEventListener('pointerup', onUp)
    },
    [computeDropTarget, onMovePanel],
  )

  const handleColumnDragDelta = useCallback(
    (dx) => {
      const totalWidth = containerRef.current?.getBoundingClientRect().width
      if (!totalWidth) return
      const pctDelta = (dx / totalWidth) * 100
      onSetSplitPct((prevPct) => prevPct + pctDelta)
    },
    [onSetSplitPct],
  )

  const renderZone = (zoneId, zoneLabel, extraClass = '') => {
    const ids = layout.zones[zoneId] || []
    const isDragging = Boolean(dragSession)
    const isTargetedZone = isDragging && dragSession.target.zone === zoneId
    const isValidZoneTarget = isTargetedZone && dragSession.target.isValid
    const showEndSlotHighlight =
      isValidZoneTarget &&
      !dragSession.target.beforePanelId &&
      !dragSession.target.afterPanelId

    if (zoneId === 'top' && ids.length === 0 && hideEmptyTopWhenIdle && !isDragging) {
      return null
    }

    return (
      <div
        ref={(el) => {
          zoneRefs.current[zoneId] = el
        }}
        className={`flex min-w-0 flex-1 flex-col gap-4 rounded-2xl transition-colors duration-150 ${
          isDragging ? 'p-1.5' : ''
        } ${
          isValidZoneTarget
            ? 'border border-[var(--accent)] bg-[var(--bg-selected)]/25'
            : isDragging && isTargetedZone && !dragSession.target.isValid
              ? 'border border-[#ff6b6b]/70 bg-[#ff453a]/5'
              : isDragging
                ? 'border border-dashed border-[var(--border-strong)]/70'
                : 'border border-transparent'
        } ${extraClass}`}
      >
        {ids.map((id) => {
          const explicitHeight = layout.heights?.[id] ?? null
          const meta = renderPanelMeta(id, { hasCustomHeight: Boolean(explicitHeight) })
          if (!meta) return null

          let dropIndicator = null
          if (isValidZoneTarget && dragSession.panelId !== id) {
            if (dragSession.target.beforePanelId === id) dropIndicator = 'before'
            else if (dragSession.target.afterPanelId === id) dropIndicator = 'after'
          }

          return (
            <DraggablePanel
              key={id}
              panelId={id}
              zoneId={zoneId}
              title={meta.title}
              subtitle={meta.subtitle}
              headerRight={meta.headerRight}
              height={explicitHeight}
              minHeight={meta.minHeight || 130}
              onResizeHeight={onResizeHeight}
              onResetHeight={onResetHeight}
              isBeingDragged={dragSession?.panelId === id}
              dropIndicator={dropIndicator}
              onStartHeaderDrag={handleStartHeaderDrag}
              registerPanelRef={registerPanelRef}
            >
              {meta.content}
            </DraggablePanel>
          )
        })}

        {/* Stretched bottom/empty area so shorter columns are 100% droppable anywhere below panels */}
        {isDragging && (
          <div
            className={`flex min-h-[64px] flex-1 items-center justify-center rounded-xl border text-[12px] font-medium transition-colors ${
              showEndSlotHighlight || (isValidZoneTarget && !dragSession.target.beforePanelId)
                ? 'border-[var(--accent)] bg-[var(--bg-selected)]/45 text-[var(--accent)]'
                : 'border-dashed border-[var(--border-hairline)] text-[var(--text-tertiary)]'
            }`}
          >
            {ids.length === 0 ? `Drop panel into ${zoneLabel}` : `Drop at end of ${zoneLabel}`}
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {isCustomized && (
        <div className="flex items-center justify-end">
          <button
            type="button"
            onClick={onResetAll}
            className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-2.5 text-[11px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <IconReset className="h-3 w-3" />
            Reset layout
          </button>
        </div>
      )}

      {renderZone('top', 'top bar')}

      {/* Stretched columns ensure left & right drop areas cover the full height cleanly */}
      <div
        ref={containerRef}
        className="flex flex-col gap-4 lg:flex-row lg:items-stretch lg:gap-0"
      >
        <div
          className="flex w-full min-w-0 flex-col lg:shrink-0 lg:basis-[var(--split-left)]"
          style={{ '--split-left': `${layout.splitPct}%` }}
        >
          {renderZone('left', 'left column', 'h-full')}
        </div>

        <ResizeSplitter
          ariaLabel="Resize left and right columns"
          onDragDelta={handleColumnDragDelta}
          onReset={onResetSplitPct}
          className="hidden lg:flex lg:w-4 lg:self-stretch"
        />

        <div className="flex min-w-0 flex-1 flex-col">
          {renderZone('right', 'right column', 'h-full')}
        </div>
      </div>

      {/* Floating pointer drag card with thin blue (droppable) or light red (non-droppable) border */}
      {dragSession && (
        <div
          aria-hidden="true"
          style={{
            left: `${dragSession.pointerX - dragSession.offsetX}px`,
            top: `${dragSession.pointerY - dragSession.offsetY}px`,
            width: `${Math.min(340, Math.max(220, dragSession.cardWidth))}px`,
          }}
          className={`pointer-events-none fixed z-50 rounded-2xl bg-[var(--bg-panel)]/95 px-4 py-3 ${
            dragSession.target.isValid
              ? 'border-[1.5px] border-[#0a84ff]'
              : 'border-[1.5px] border-[#ff7a7a]'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <IconGrip
                className={`h-3.5 w-3.5 shrink-0 ${
                  dragSession.target.isValid ? 'text-[#0a84ff]' : 'text-[#ff7a7a]'
                }`}
              />
              <span className="truncate text-[13px] font-semibold text-[var(--text-primary)]">
                {dragSession.title}
              </span>
            </div>
            <span
              className={`shrink-0 rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                dragSession.target.isValid
                  ? 'bg-[#0a84ff]/15 text-[#0a84ff]'
                  : 'bg-[#ff453a]/12 text-[#ff7a7a]'
              }`}
            >
              {dragSession.target.isValid ? `Drop in ${dragSession.target.zone}` : 'Cannot drop'}
            </span>
          </div>
        </div>
      )}
    </div>
  )
}

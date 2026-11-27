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
 * Unified Apple-styled draggable & vertically resizable panel shell.
 * Dragging only initiates from the grip handle so inner buttons/sliders/canvases never conflict.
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
  dragState,
  onDragStartPanel,
  onDragOverTarget,
  onDropOnPanel,
  onDragEndPanel,
  children,
}) {
  const [canDrag, setCanDrag] = useState(false)
  const isDraggingRef = useRef(false)
  const panelRef = useRef(null)
  const [isResizing, setIsResizing] = useState(false)

  const isDraggingThis = dragState.draggingId === panelId
  const isDropHighlight =
    dragState.draggingId &&
    dragState.draggingId !== panelId &&
    dragState.overPanelId === panelId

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

  return (
    <section
      ref={panelRef}
      draggable={canDrag}
      onDragStart={(e) => {
        if (!canDrag) {
          e.preventDefault()
          return
        }
        isDraggingRef.current = true
        e.dataTransfer.effectAllowed = 'move'
        e.dataTransfer.setData('text/plain', panelId)
        onDragStartPanel(panelId, zoneId)
      }}
      onDragOver={(e) => {
        if (!dragState.draggingId || dragState.draggingId === panelId) return
        e.preventDefault()
        e.stopPropagation()
        e.dataTransfer.dropEffect = 'move'
        onDragOverTarget(zoneId, panelId)
      }}
      onDrop={(e) => {
        if (!dragState.draggingId) return
        e.preventDefault()
        e.stopPropagation()
        onDropOnPanel(zoneId, panelId)
      }}
      onDragEnd={() => {
        isDraggingRef.current = false
        setCanDrag(false)
        onDragEndPanel()
      }}
      style={height ? { height: `${height}px` } : undefined}
      className={`mac-panel relative flex flex-col overflow-hidden transition-shadow duration-150 ${
        isDraggingThis ? 'opacity-55' : ''
      } ${isDropHighlight ? 'ring-2 ring-[var(--accent)]' : ''}`}
    >
      {/* Unified Header with Drag Grip */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--border-hairline)] px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            aria-label={`Drag to reorder ${title}`}
            title="Drag to move panel"
            onMouseEnter={() => setCanDrag(true)}
            onMouseLeave={() => {
              if (!isDraggingRef.current) setCanDrag(false)
            }}
            onPointerDown={() => setCanDrag(true)}
            onPointerUp={() => {
              if (!isDraggingRef.current) setCanDrag(false)
            }}
            onFocus={() => setCanDrag(true)}
            onBlur={() => {
              if (!isDraggingRef.current) setCanDrag(false)
            }}
            className="-ml-1.5 flex h-7 w-6 shrink-0 cursor-grab items-center justify-center rounded-md text-[var(--text-tertiary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] active:cursor-grabbing"
          >
            <IconGrip className="h-3.5 w-3.5" />
          </button>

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

        <div className="flex shrink-0 items-center gap-1.5">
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

      {/* Scrollable Inner Body when explicitly resized */}
      <div className={`min-h-0 flex-1 ${height ? 'overflow-y-auto' : ''} p-4`}>{children}</div>

      {/* Bottom Edge Vertical Resize Handle */}
      <div
        role="separator"
        aria-orientation="horizontal"
        aria-label={`Resize ${title} height`}
        title="Drag edge to resize height · Double-click for auto"
        onPointerDown={handleHeightPointerDown}
        onDoubleClick={() => onResetHeight(panelId)}
        className="group relative flex h-2.5 shrink-0 cursor-ns-resize items-center justify-center border-t border-transparent hover:border-[var(--border-hairline)]"
      >
        <span
          className={`h-0.5 w-10 rounded-full transition-colors duration-150 ${
            isResizing
              ? 'bg-[var(--accent)]'
              : 'bg-[var(--border-strong)]/60 group-hover:bg-[var(--accent)]'
          }`}
        />
      </div>
    </section>
  )
}

/**
 * Reusable Drop Zone container supporting top full-width + resizable left/right split columns.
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
  const [dragState, setDragState] = useState({
    draggingId: null,
    fromZone: null,
    overZone: null,
    overPanelId: null,
  })

  const clearDrag = useCallback(() => {
    setDragState({ draggingId: null, fromZone: null, overZone: null, overPanelId: null })
  }, [])

  const handleColumnDragDelta = useCallback(
    (dx) => {
      const totalWidth = containerRef.current?.getBoundingClientRect().width
      if (!totalWidth) return
      const pctDelta = (dx / totalWidth) * 100
      onSetSplitPct((prevPct) => prevPct + pctDelta)
    },
    [onSetSplitPct],
  )

  const renderZone = (zoneId, zoneLabel) => {
    const ids = layout.zones[zoneId] || []
    const isZoneOver =
      dragState.draggingId && dragState.overZone === zoneId && !dragState.overPanelId

    if (
      zoneId === 'top' &&
      ids.length === 0 &&
      hideEmptyTopWhenIdle &&
      !dragState.draggingId
    ) {
      return null
    }

    return (
      <div
        onDragOver={(e) => {
          if (!dragState.draggingId) return
          e.preventDefault()
          e.dataTransfer.dropEffect = 'move'
          setDragState((prev) => ({ ...prev, overZone: zoneId, overPanelId: null }))
        }}
        onDrop={(e) => {
          if (!dragState.draggingId) return
          e.preventDefault()
          onMovePanel(dragState.draggingId, zoneId, null)
          clearDrag()
        }}
        className={`flex min-w-0 flex-col gap-4 rounded-2xl transition-colors duration-150 ${
          isZoneOver ? 'bg-[var(--bg-selected)]/40 ring-1 ring-[var(--accent)]/50' : ''
        } ${ids.length === 0 && dragState.draggingId ? 'border border-dashed border-[var(--border-strong)] p-4' : ''}`}
      >
        {ids.length === 0 ? (
          <div className="flex min-h-[56px] items-center justify-center rounded-xl text-[12px] text-[var(--text-tertiary)]">
            Drop panel into {zoneLabel}
          </div>
        ) : (
          ids.map((id) => {
            const meta = renderPanelMeta(id)
            if (!meta) return null
            return (
              <DraggablePanel
                key={id}
                panelId={id}
                zoneId={zoneId}
                title={meta.title}
                subtitle={meta.subtitle}
                headerRight={meta.headerRight}
                height={layout.heights?.[id] ?? null}
                minHeight={meta.minHeight || 130}
                onResizeHeight={onResizeHeight}
                onResetHeight={onResetHeight}
                dragState={dragState}
                onDragStartPanel={(panelId, fromZone) =>
                  setDragState({ draggingId: panelId, fromZone, overZone: fromZone, overPanelId: null })
                }
                onDragOverTarget={(overZone, overPanelId) =>
                  setDragState((prev) => ({ ...prev, overZone, overPanelId }))
                }
                onDropOnPanel={(targetZone, beforePanelId) => {
                  if (dragState.draggingId) {
                    onMovePanel(dragState.draggingId, targetZone, beforePanelId)
                  }
                  clearDrag()
                }}
                onDragEndPanel={clearDrag}
              >
                {meta.content}
              </DraggablePanel>
            )
          })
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

      {/* Resizable Left / Right Split on Desktop; Clean Stack on Narrow Screens */}
      <div
        ref={containerRef}
        className="flex flex-col gap-4 lg:flex-row lg:items-start lg:gap-0"
      >
        <div
          className="w-full min-w-0 lg:shrink-0 lg:basis-[var(--split-left)]"
          style={{ '--split-left': `${layout.splitPct}%` }}
        >
          {renderZone('left', 'left column')}
        </div>

        <ResizeSplitter
          ariaLabel="Resize left and right columns"
          onDragDelta={handleColumnDragDelta}
          onReset={onResetSplitPct}
          className="hidden lg:flex lg:w-4 lg:self-stretch"
        />

        <div className="min-w-0 flex-1">{renderZone('right', 'right column')}</div>
      </div>
    </div>
  )
}

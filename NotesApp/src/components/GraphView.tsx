import { useEffect, useRef, useCallback, useState } from 'react'
import {
  forceSimulation,
  forceLink,
  forceManyBody,
  forceCenter,
  forceCollide,
  SimulationNodeDatum,
  SimulationLinkDatum,
} from 'd3-force'
import { X, ExternalLink, Tag } from 'lucide-react'
import { Note } from '../types'
import { getColorOption } from '../utils/noteColors'

interface GraphNode extends SimulationNodeDatum {
  id: string
  note: Note
}

interface GraphLink extends SimulationLinkDatum<GraphNode> {
  source: GraphNode | string
  target: GraphNode | string
}

interface GraphViewProps {
  notes: Note[]
  backlinkIndex: Map<string, Note[]>
  isDark: boolean
  onNoteOpen: (note: Note) => void
}

const NODE_RADIUS = 18
const FONT_SIZE = 11

export default function GraphView({ notes, backlinkIndex, isDark, onNoteOpen }: GraphViewProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const simRef = useRef<ReturnType<typeof forceSimulation<GraphNode, GraphLink>> | null>(null)
  const nodesRef = useRef<GraphNode[]>([])
  const linksRef = useRef<GraphLink[]>([])
  const transformRef = useRef({ x: 0, y: 0, scale: 1 })
  const draggingNodeRef = useRef<GraphNode | null>(null)
  const dragStartClientRef = useRef<{ x: number; y: number } | null>(null)
  const panningRef = useRef<{ startX: number; startY: number; tx: number; ty: number } | null>(null)
  const hoveredNodeRef = useRef<GraphNode | null>(null)
  const selectedNodeRef = useRef<GraphNode | null>(null)
  const animFrameRef = useRef<number>(0)

  const [tooltip, setTooltip] = useState<{ x: number; y: number; note: Note } | null>(null)
  const [selectedNote, setSelectedNote] = useState<Note | null>(null)
  const [selectedCardPos, setSelectedCardPos] = useState<{ x: number; y: number } | null>(null)
  const [nodeCount, setNodeCount] = useState(0)
  const [edgeCount, setEdgeCount] = useState(0)

  // ─── Build connected-node set for selected node ────────────────
  const getConnectedIds = useCallback((nodeId: string): Set<string> => {
    const connected = new Set<string>([nodeId])
    for (const link of linksRef.current) {
      const src = (link.source as GraphNode).id
      const tgt = (link.target as GraphNode).id
      if (src === nodeId) connected.add(tgt)
      if (tgt === nodeId) connected.add(src)
    }
    return connected
  }, [])

  // ─── Canvas drawing ────────────────────────────────────────────
  const draw = useCallback(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const { width, height } = canvas
    ctx.clearRect(0, 0, width, height)

    const { x: tx, y: ty, scale } = transformRef.current
    ctx.save()
    ctx.translate(tx, ty)
    ctx.scale(scale, scale)

    const selNode = selectedNodeRef.current
    const connectedIds = selNode ? getConnectedIds(selNode.id) : null

    // Draw edges
    ctx.lineWidth = 1.5 / scale
    for (const link of linksRef.current) {
      const src = link.source as GraphNode
      const tgt = link.target as GraphNode
      if (src.x == null || tgt.x == null) continue

      const isConnected = connectedIds
        ? connectedIds.has(src.id) && connectedIds.has(tgt.id)
        : false

      ctx.beginPath()
      ctx.moveTo(src.x!, src.y!)
      ctx.lineTo(tgt.x!, tgt.y!)

      if (connectedIds) {
        if (isConnected) {
          ctx.strokeStyle = '#f59e0b'
          ctx.globalAlpha = 0.85
          ctx.lineWidth = 2 / scale
        } else {
          ctx.strokeStyle = isDark ? '#374151' : '#e5e7eb'
          ctx.globalAlpha = 0.25
          ctx.lineWidth = 1 / scale
        }
      } else {
        ctx.strokeStyle = isDark ? '#6b7280' : '#9ca3af'
        ctx.globalAlpha = 0.45
      }
      ctx.stroke()
      ctx.globalAlpha = 1
      ctx.lineWidth = 1.5 / scale
    }

    // Draw nodes
    for (const node of nodesRef.current) {
      if (node.x == null) continue
      const colorOpt = getColorOption(node.note.color)
      const fillColor = isDark ? colorOpt.darkBg : colorOpt.bg
      const borderColor = isDark ? colorOpt.darkBorder : colorOpt.border
      const isHovered = hoveredNodeRef.current?.id === node.id
      const isSelected = selNode?.id === node.id
      const isDimmed = connectedIds ? !connectedIds.has(node.id) : false

      const r = isSelected ? NODE_RADIUS * 1.3 : isHovered ? NODE_RADIUS * 1.15 : NODE_RADIUS

      if (isDimmed) ctx.globalAlpha = 0.3

      // Selection glow
      if (isSelected) {
        ctx.beginPath()
        ctx.arc(node.x!, node.y!, r + 6 / scale, 0, Math.PI * 2)
        ctx.fillStyle = 'rgba(245, 158, 11, 0.2)'
        ctx.fill()
      }

      // Circle fill
      ctx.beginPath()
      ctx.arc(node.x!, node.y!, r, 0, Math.PI * 2)
      ctx.fillStyle = node.note.color === 'default'
        ? (isDark ? '#1f2937' : '#f9fafb')
        : fillColor
      ctx.fill()

      // Border
      ctx.strokeStyle = isSelected
        ? '#f59e0b'
        : isHovered
          ? '#fbbf24'
          : (node.note.color === 'default' ? (isDark ? '#374151' : '#e5e7eb') : borderColor)
      ctx.lineWidth = (isSelected ? 2.5 : isHovered ? 2 : 1.5) / scale
      ctx.stroke()

      // Pin dot
      if (node.note.pinned) {
        ctx.fillStyle = '#f59e0b'
        ctx.beginPath()
        ctx.arc(node.x! + r * 0.62, node.y! - r * 0.62, 4 / scale, 0, Math.PI * 2)
        ctx.fill()
      }

      // Label
      const label = node.note.title || node.note.id
      const truncated = label.length > 18 ? label.slice(0, 16) + '…' : label
      ctx.font = `${isSelected ? 600 : 400} ${FONT_SIZE / scale}px system-ui,sans-serif`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'top'
      ctx.fillStyle = isSelected
        ? '#f59e0b'
        : isDark ? '#d1d5db' : '#374151'
      ctx.fillText(truncated, node.x!, node.y! + r + 3 / scale)

      ctx.globalAlpha = 1
    }

    ctx.restore()
  }, [isDark, getConnectedIds])

  // ─── Animation loop ────────────────────────────────────────────
  const startLoop = useCallback(() => {
    const loop = () => {
      draw()
      animFrameRef.current = requestAnimationFrame(loop)
    }
    animFrameRef.current = requestAnimationFrame(loop)
  }, [draw])

  // ─── Build graph ───────────────────────────────────────────────
  useEffect(() => {
    const activeNotes = notes.filter(n => !n.trashed && !n.archived)
    const nodes: GraphNode[] = activeNotes.map(note => ({
      id: note.id,
      note,
      x: (Math.random() - 0.5) * 400,
      y: (Math.random() - 0.5) * 400,
    }))
    const nodeById = new Map(nodes.map(n => [n.id, n]))

    const links: GraphLink[] = []
    for (const [targetId, sources] of backlinkIndex) {
      const targetNode = nodeById.get(targetId)
      if (!targetNode) continue
      for (const src of sources) {
        const srcNode = nodeById.get(src.id)
        if (srcNode) links.push({ source: srcNode, target: targetNode })
      }
    }

    nodesRef.current = nodes
    linksRef.current = links
    setNodeCount(nodes.length)
    setEdgeCount(links.length)
    selectedNodeRef.current = null
    setSelectedNote(null)
    setSelectedCardPos(null)

    simRef.current?.stop()

    const canvas = canvasRef.current
    const w = canvas?.width ?? 800
    const h = canvas?.height ?? 600

    const sim = forceSimulation<GraphNode, GraphLink>(nodes)
      .force('link', forceLink<GraphNode, GraphLink>(links).id(d => d.id).distance(130).strength(0.4))
      .force('charge', forceManyBody<GraphNode>().strength(-250))
      .force('center', forceCenter<GraphNode>(w / 2, h / 2))
      .force('collide', forceCollide<GraphNode>(NODE_RADIUS * 2.4))

    sim.on('tick', draw)
    simRef.current = sim
    transformRef.current = { x: 0, y: 0, scale: 1 }
  }, [notes, backlinkIndex, draw])

  // ─── Resize canvas ─────────────────────────────────────────────
  useEffect(() => {
    const canvas = canvasRef.current
    const container = containerRef.current
    if (!canvas || !container) return
    const observer = new ResizeObserver(entries => {
      for (const entry of entries) {
        canvas.width = entry.contentRect.width
        canvas.height = entry.contentRect.height
        draw()
      }
    })
    observer.observe(container)
    canvas.width = container.clientWidth
    canvas.height = container.clientHeight
    return () => observer.disconnect()
  }, [draw])

  useEffect(() => {
    startLoop()
    return () => cancelAnimationFrame(animFrameRef.current)
  }, [startLoop])

  // ─── Coordinate helpers ────────────────────────────────────────
  const canvasToWorld = (cx: number, cy: number) => {
    const { x, y, scale } = transformRef.current
    return { wx: (cx - x) / scale, wy: (cy - y) / scale }
  }

  const worldToCanvas = (wx: number, wy: number) => {
    const { x, y, scale } = transformRef.current
    return { cx: wx * scale + x, cy: wy * scale + y }
  }

  const getNodeAt = (wx: number, wy: number): GraphNode | null => {
    for (let i = nodesRef.current.length - 1; i >= 0; i--) {
      const n = nodesRef.current[i]
      if (n.x == null || n.y == null) continue
      const dx = wx - n.x, dy = wy - n.y
      if (dx * dx + dy * dy <= NODE_RADIUS * NODE_RADIUS * 1.8) return n
    }
    return null
  }

  // Show info card anchored to canvas position of selected node
  const showCardForNode = useCallback((node: GraphNode) => {
    const canvas = canvasRef.current
    if (!canvas || node.x == null || node.y == null) return
    const { cx, cy } = worldToCanvas(node.x, node.y)
    const r = NODE_RADIUS * transformRef.current.scale
    // Place card to the right, or left if near right edge
    const cardW = 220
    const left = cx + r + 12
    const top = cy - 40
    const clampedLeft = left + cardW > canvas.clientWidth ? cx - cardW - r - 12 : left
    const clampedTop = Math.max(8, Math.min(top, canvas.clientHeight - 200))
    setSelectedCardPos({ x: clampedLeft, y: clampedTop })
  }, [])

  // ─── Mouse events ──────────────────────────────────────────────
  const handleMouseDown = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = canvasRef.current!.getBoundingClientRect()
    const cx = e.clientX - rect.left
    const cy = e.clientY - rect.top
    const { wx, wy } = canvasToWorld(cx, cy)
    const node = getNodeAt(wx, wy)

    dragStartClientRef.current = { x: e.clientX, y: e.clientY }

    if (node) {
      draggingNodeRef.current = node
      simRef.current?.alphaTarget(0.3).restart()
      node.fx = node.x
      node.fy = node.y
    } else {
      panningRef.current = {
        startX: e.clientX,
        startY: e.clientY,
        tx: transformRef.current.x,
        ty: transformRef.current.y,
      }
    }
  }, [])

  const handleMouseMove = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = canvasRef.current!.getBoundingClientRect()
    const cx = e.clientX - rect.left
    const cy = e.clientY - rect.top

    if (draggingNodeRef.current) {
      const { wx, wy } = canvasToWorld(cx, cy)
      draggingNodeRef.current.fx = wx
      draggingNodeRef.current.fy = wy
      // Update card position live while dragging selected node
      if (selectedNodeRef.current?.id === draggingNodeRef.current.id) {
        showCardForNode(draggingNodeRef.current)
      }
      return
    }

    if (panningRef.current) {
      transformRef.current.x = panningRef.current.tx + (e.clientX - panningRef.current.startX)
      transformRef.current.y = panningRef.current.ty + (e.clientY - panningRef.current.startY)
      // Update card position on pan
      if (selectedNodeRef.current) showCardForNode(selectedNodeRef.current)
      return
    }

    // Hover detection
    const { wx, wy } = canvasToWorld(cx, cy)
    const node = getNodeAt(wx, wy)
    const prev = hoveredNodeRef.current
    if (node?.id !== prev?.id) {
      hoveredNodeRef.current = node
      if (node) {
        setTooltip({ x: cx, y: cy, note: node.note })
      } else {
        setTooltip(null)
      }
    }
  }, [showCardForNode])

  const handleMouseUp = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    const startClient = dragStartClientRef.current

    if (draggingNodeRef.current && startClient) {
      const node = draggingNodeRef.current
      const pixelDx = e.clientX - startClient.x
      const pixelDy = e.clientY - startClient.y

      // Click = mouse barely moved (< 8px)
      if (Math.abs(pixelDx) < 8 && Math.abs(pixelDy) < 8) {
        if (selectedNodeRef.current?.id === node.id) {
          // Second click on selected node → open it
          onNoteOpen(node.note)
        } else {
          // First click → select it, show info card
          selectedNodeRef.current = node
          setSelectedNote(node.note)
          setTooltip(null)
          showCardForNode(node)
        }
      }

      node.fx = null
      node.fy = null
      simRef.current?.alphaTarget(0)
      draggingNodeRef.current = null
    } else if (panningRef.current && startClient) {
      // Click on background → deselect
      const pixelDx = e.clientX - startClient.x
      const pixelDy = e.clientY - startClient.y
      if (Math.abs(pixelDx) < 4 && Math.abs(pixelDy) < 4) {
        selectedNodeRef.current = null
        setSelectedNote(null)
        setSelectedCardPos(null)
      }
    }

    panningRef.current = null
    dragStartClientRef.current = null
  }, [onNoteOpen, showCardForNode])

  const handleMouseLeave = useCallback(() => {
    hoveredNodeRef.current = null
    setTooltip(null)
    if (draggingNodeRef.current) {
      draggingNodeRef.current.fx = null
      draggingNodeRef.current.fy = null
      simRef.current?.alphaTarget(0)
      draggingNodeRef.current = null
    }
    panningRef.current = null
    dragStartClientRef.current = null
  }, [])

  const handleWheel = useCallback((e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault()
    const rect = canvasRef.current!.getBoundingClientRect()
    const cx = e.clientX - rect.left
    const cy = e.clientY - rect.top
    const delta = e.deltaY > 0 ? 0.9 : 1.1
    const newScale = Math.max(0.15, Math.min(4, transformRef.current.scale * delta))
    const { x, y, scale } = transformRef.current
    transformRef.current = {
      x: cx - (cx - x) * (newScale / scale),
      y: cy - (cy - y) * (newScale / scale),
      scale: newScale,
    }
    if (selectedNodeRef.current) showCardForNode(selectedNodeRef.current)
  }, [showCardForNode])

  const resetView = useCallback(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    transformRef.current = { x: canvas.width / 2, y: canvas.height / 2, scale: 1 }
    simRef.current?.alpha(0.3).restart()
    if (selectedNodeRef.current) showCardForNode(selectedNodeRef.current)
  }, [showCardForNode])

  const cursor = draggingNodeRef.current ? 'grabbing'
    : hoveredNodeRef.current ? 'pointer'
    : panningRef.current ? 'grabbing'
    : 'grab'

  // Backlinks for selected note
  const selectedBacklinks = selectedNote ? (backlinkIndex.get(selectedNote.id) ?? []) : []

  return (
    <div ref={containerRef} className="relative flex-1 h-full bg-gray-50 dark:bg-gray-950 overflow-hidden">
      <canvas
        ref={canvasRef}
        style={{ cursor, display: 'block', width: '100%', height: '100%' }}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseLeave}
        onWheel={handleWheel}
      />

      {/* Controls */}
      <div className="absolute top-4 left-4 flex flex-col gap-2 pointer-events-none">
        <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl px-3 py-2 shadow-md text-xs text-gray-500 dark:text-gray-400 pointer-events-auto">
          <div className="font-semibold text-gray-700 dark:text-gray-300 mb-1">Graph-Ansicht</div>
          <div>{nodeCount} Notizen · {edgeCount} Verbindungen</div>
          <div className="mt-1 opacity-60">Klick = auswählen · 2× Klick = öffnen · Ziehen = bewegen</div>
        </div>
        <button
          onClick={resetView}
          className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg px-3 py-1.5 text-xs text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 shadow-md transition-colors pointer-events-auto"
        >
          Ansicht zurücksetzen
        </button>
      </div>

      {/* Selected node info card */}
      {selectedNote && selectedCardPos && (
        <div
          className="absolute bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl shadow-2xl z-10 w-56 overflow-hidden animate-fade-in"
          style={{ left: selectedCardPos.x, top: selectedCardPos.y }}
        >
          {/* Header */}
          <div className="flex items-start justify-between gap-2 px-3 pt-3 pb-2 border-b border-gray-100 dark:border-gray-800">
            <div className="flex-1 min-w-0">
              <div className="font-semibold text-sm text-gray-900 dark:text-gray-100 truncate">
                {selectedNote.title || selectedNote.id}
              </div>
              {selectedNote.folder && (
                <div className="text-[10px] text-gray-400 dark:text-gray-500 truncate mt-0.5">
                  {selectedNote.folder}
                </div>
              )}
            </div>
            <button
              onClick={() => { selectedNodeRef.current = null; setSelectedNote(null); setSelectedCardPos(null) }}
              className="flex-shrink-0 p-0.5 rounded hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-400 transition-colors"
            >
              <X size={13} />
            </button>
          </div>

          {/* Tags */}
          {selectedNote.tags.length > 0 && (
            <div className="px-3 py-2 flex flex-wrap gap-1 border-b border-gray-100 dark:border-gray-800">
              <Tag size={10} className="text-gray-400 mt-0.5 flex-shrink-0" />
              {selectedNote.tags.map(t => (
                <span key={t} className="text-[10px] text-gray-500 dark:text-gray-400 bg-gray-100 dark:bg-gray-800 rounded px-1.5 py-0.5">{t}</span>
              ))}
            </div>
          )}

          {/* Connection stats */}
          <div className="px-3 py-2 text-[11px] text-gray-500 dark:text-gray-400 space-y-1 border-b border-gray-100 dark:border-gray-800">
            {selectedBacklinks.length > 0 && (
              <div>
                <span className="text-yellow-600 dark:text-yellow-400 font-medium">← {selectedBacklinks.length}</span>
                {' '}Backlink{selectedBacklinks.length !== 1 ? 's' : ''}
                <div className="mt-0.5 flex flex-wrap gap-0.5">
                  {selectedBacklinks.slice(0, 4).map(n => (
                    <button
                      key={n.id}
                      onClick={() => {
                        const node = nodesRef.current.find(nd => nd.id === n.id)
                        if (node) {
                          selectedNodeRef.current = node
                          setSelectedNote(n)
                          showCardForNode(node)
                        }
                      }}
                      className="text-[10px] text-yellow-600 dark:text-yellow-400 hover:underline truncate max-w-[90px]"
                    >
                      {n.title || n.id}
                    </button>
                  ))}
                  {selectedBacklinks.length > 4 && (
                    <span className="text-[10px] text-gray-400">+{selectedBacklinks.length - 4}</span>
                  )}
                </div>
              </div>
            )}
            {(() => {
              const outLinks = linksRef.current.filter(l => (l.source as GraphNode).id === selectedNote.id)
              return outLinks.length > 0 ? (
                <div>
                  <span className="text-blue-500 dark:text-blue-400 font-medium">→ {outLinks.length}</span>
                  {' '}ausgehende Links
                </div>
              ) : null
            })()}
            {selectedBacklinks.length === 0 && linksRef.current.filter(l => (l.source as GraphNode).id === selectedNote.id).length === 0 && (
              <div className="opacity-60">Keine Verbindungen</div>
            )}
          </div>

          {/* Actions */}
          <div className="px-3 py-2 flex gap-2">
            <button
              onClick={() => onNoteOpen(selectedNote)}
              className="flex-1 flex items-center justify-center gap-1.5 text-xs bg-yellow-400 hover:bg-yellow-500 text-gray-900 font-medium rounded-lg px-2 py-1.5 transition-colors"
            >
              <ExternalLink size={11} />
              Öffnen
            </button>
          </div>
        </div>
      )}

      {/* Hover tooltip (only when no node selected or different node) */}
      {tooltip && (!selectedNote || selectedNote.id !== tooltip.note.id) && (
        <div
          className="absolute pointer-events-none bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg px-3 py-2 shadow-xl text-xs max-w-48 z-10"
          style={{ left: tooltip.x + 14, top: tooltip.y - 10 }}
        >
          <div className="font-semibold text-gray-800 dark:text-gray-100 mb-0.5">
            {tooltip.note.title || tooltip.note.id}
          </div>
          {tooltip.note.tags.length > 0 && (
            <div className="text-gray-500 dark:text-gray-400">
              {tooltip.note.tags.slice(0, 4).join(', ')}
            </div>
          )}
          <div className="text-gray-400 dark:text-gray-500 mt-0.5 opacity-70">
            Klick zum Auswählen
          </div>
        </div>
      )}

      {/* Legend */}
      <div className="absolute bottom-4 left-4 bg-white/80 dark:bg-gray-900/80 border border-gray-200 dark:border-gray-700 rounded-xl px-3 py-2 shadow-md text-xs text-gray-500 dark:text-gray-400 backdrop-blur-sm">
        <div className="flex items-center gap-2 mb-1">
          <span className="w-3 h-3 rounded-full border-2 border-yellow-400 flex-shrink-0" />
          1× Klick: Infokarte · 2× Klick: Öffnen
        </div>
        <div className="flex items-center gap-2">
          <span className="w-5 h-px bg-yellow-400 flex-shrink-0" />
          Verbundene Links werden hervorgehoben
        </div>
      </div>
    </div>
  )
}

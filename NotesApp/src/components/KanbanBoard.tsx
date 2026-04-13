import { useState, useRef } from 'react'
import { Plus, ChevronDown, ChevronUp, X } from 'lucide-react'
import { Note, ProjectConfig, KanbanColumn } from '../types'
import { parseTasksFromNote, formatDueDate, getDueDateStatus } from '../utils/tasks'

type CardPriority = 'high' | 'medium' | 'low' | 'none'

interface KanbanBoardProps {
  config: ProjectConfig
  folderPath: string
  allNotes: Note[]
  isDark: boolean
  onNoteOpen: (note: Note) => void
  onConfigSave: (config: ProjectConfig) => Promise<void>
  onCreateNote: (folderPath: string, targetColumn: string) => void
}

type PriorityFilter = 'all' | 'high' | 'medium' | 'low' | 'none'

function getProjectNotes(allNotes: Note[], folderPath: string): Note[] {
  return allNotes.filter(n => {
    if (n.archived || n.trashed) return false
    if (folderPath === '') return true
    return n.folder === folderPath || n.folder.startsWith(folderPath + '/')
  })
}

const CARD_PRIORITY_COLORS: Record<CardPriority, string> = {
  high: 'text-red-500', medium: 'text-amber-500', low: 'text-green-500', none: 'text-gray-400',
}
const CARD_PRIORITY_LABELS: Record<CardPriority, string> = {
  high: 'Hoch', medium: 'Mittel', low: 'Niedrig', none: 'Keine',
}
const CARD_PRIORITY_BORDER: Record<CardPriority, string> = {
  high: 'border-l-4 border-l-red-400',
  medium: 'border-l-4 border-l-amber-400',
  low: 'border-l-4 border-l-green-400',
  none: '',
}

function KanbanCard({
  note,
  cardPriority,
  isDark,
  onOpen,
  onRemove,
  onDragStart,
  onPriorityChange,
}: {
  note: Note
  cardPriority: CardPriority
  isDark: boolean
  onOpen: () => void
  onRemove: () => void
  onDragStart: (e: React.DragEvent) => void
  onPriorityChange: (p: CardPriority) => void
}) {
  const [showPriorityPicker, setShowPriorityPicker] = useState(false)

  const tasks = parseTasksFromNote(note)
  const total = tasks.length
  const done = tasks.filter(t => t.checked).length
  const pct = total > 0 ? Math.round((done / total) * 100) : 0
  const openTasks = tasks.filter(t => !t.checked)
  const earliestTask = openTasks
    .filter(t => t.dueDate)
    .sort((a, b) => (a.dueDate ?? '') < (b.dueDate ?? '') ? -1 : 1)[0]

  const dueBadge = earliestTask?.dueDate ? (
    <span className={`text-[10px] px-1.5 py-0.5 rounded-full due-badge ${getDueDateStatus(earliestTask.dueDate)}`}>
      {formatDueDate(earliestTask.dueDate)}
    </span>
  ) : null

  return (
    <div
      draggable
      onDragStart={onDragStart}
      onClick={onOpen}
      className={`group/card relative bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl p-3 cursor-pointer
        hover:border-yellow-300 dark:hover:border-yellow-700 hover:shadow-md transition-all select-none ${CARD_PRIORITY_BORDER[cardPriority]}`}
    >
      {/* Remove button */}
      <button
        className="absolute top-2 right-2 opacity-0 group-hover/card:opacity-100 text-gray-400 hover:text-red-500 transition-all"
        onMouseDown={e => { e.stopPropagation() }}
        onClick={e => { e.stopPropagation(); onRemove() }}
        title="Vom Board entfernen"
      >
        <X size={12} />
      </button>

      <div className="pr-5">
        <p className="text-sm font-medium text-gray-800 dark:text-gray-100 line-clamp-2 leading-snug">
          {note.title || note.id}
        </p>
      </div>

      {note.tags.length > 0 && (
        <div className="flex flex-wrap gap-1 mt-1.5">
          {note.tags.slice(0, 3).map(tag => (
            <span key={tag} className="text-[10px] px-1.5 py-0.5 rounded-full bg-gray-100 dark:bg-gray-700 text-gray-500 dark:text-gray-400">
              {tag}
            </span>
          ))}
          {note.tags.length > 3 && (
            <span className="text-[10px] text-gray-400">+{note.tags.length - 3}</span>
          )}
        </div>
      )}

      {total > 0 && (
        <div className="flex items-center gap-2 mt-2">
          <div className="flex-1 h-1 bg-gray-200 dark:bg-gray-600 rounded-full overflow-hidden">
            <div className="h-full bg-yellow-400 rounded-full transition-all" style={{ width: `${pct}%` }} />
          </div>
          <span className="text-[10px] text-gray-400">{done}/{total}</span>
        </div>
      )}

      {/* Priority + due date row */}
      <div className="flex items-center gap-1.5 mt-2 flex-wrap">
        {/* Priority picker button */}
        <div className="relative" onClick={e => e.stopPropagation()}>
          <button
            className={`text-[10px] font-medium flex items-center gap-0.5 px-1.5 py-0.5 rounded-md hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors ${CARD_PRIORITY_COLORS[cardPriority]}`}
            onMouseDown={e => e.stopPropagation()}
            onClick={e => { e.stopPropagation(); setShowPriorityPicker(v => !v) }}
            title="Priorität setzen"
          >
            ● {cardPriority !== 'none' ? CARD_PRIORITY_LABELS[cardPriority] : <span className="text-gray-400">Prio</span>}
          </button>
          {showPriorityPicker && (
            <div className="absolute bottom-full left-0 mb-1 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl shadow-xl py-1 z-30 min-w-24">
              {(['high', 'medium', 'low', 'none'] as CardPriority[]).map(p => (
                <button
                  key={p}
                  className={`w-full text-left px-3 py-1.5 text-xs hover:bg-gray-50 dark:hover:bg-gray-800 flex items-center gap-1.5
                    ${cardPriority === p ? 'font-semibold' : ''} ${CARD_PRIORITY_COLORS[p]}`}
                  onMouseDown={e => e.stopPropagation()}
                  onClick={e => { e.stopPropagation(); onPriorityChange(p); setShowPriorityPicker(false) }}
                >
                  ● {CARD_PRIORITY_LABELS[p]}
                </button>
              ))}
            </div>
          )}
        </div>
        {dueBadge}
      </div>
    </div>
  )
}

export default function KanbanBoard({
  config,
  folderPath,
  allNotes,
  isDark,
  onNoteOpen,
  onConfigSave,
  onCreateNote,
}: KanbanBoardProps) {
  const [dragNoteId, setDragNoteId] = useState<string | null>(null)
  const [dragOverCol, setDragOverCol] = useState<string | null>(null)
  const [showAddDropdown, setShowAddDropdown] = useState<string | null>(null)
  const [priorityFilter, setPriorityFilter] = useState<PriorityFilter>('all')
  const addDropdownRef = useRef<HTMLDivElement>(null)

  const projectNotes = getProjectNotes(allNotes, folderPath)
  const boardNoteIds = new Set(Object.keys(config.kanban.cards))
  const notOnBoard = projectNotes.filter(n => !boardNoteIds.has(n.id))

  const getNoteById = (id: string) => projectNotes.find(n => n.id === id)

  const getCardPriority = (noteId: string): CardPriority =>
    (config.kanban.cards[noteId]?.priority as CardPriority | undefined) ?? 'none'

  const handleDragStart = (e: React.DragEvent, noteId: string) => {
    setDragNoteId(noteId)
    e.dataTransfer.effectAllowed = 'move'
  }

  const handleDrop = (e: React.DragEvent, targetColumn: string) => {
    e.preventDefault()
    if (!dragNoteId) return
    const existing = config.kanban.cards[dragNoteId] ?? {}
    const newCards = { ...config.kanban.cards, [dragNoteId]: { ...existing, column: targetColumn } }
    onConfigSave({ ...config, kanban: { ...config.kanban, cards: newCards } })
    setDragNoteId(null)
    setDragOverCol(null)
  }

  const addNoteToColumn = (noteId: string, column: string) => {
    const newCards = { ...config.kanban.cards, [noteId]: { column } }
    onConfigSave({ ...config, kanban: { ...config.kanban, cards: newCards } })
    setShowAddDropdown(null)
  }

  const handleCardPriorityChange = (noteId: string, priority: CardPriority) => {
    const existing = config.kanban.cards[noteId] ?? { column: config.kanban.columns[0]?.id ?? '' }
    const newCards = { ...config.kanban.cards, [noteId]: { ...existing, priority } }
    onConfigSave({ ...config, kanban: { ...config.kanban, cards: newCards } })
  }

  const removeFromBoard = (noteId: string) => {
    const newCards = { ...config.kanban.cards }
    delete newCards[noteId]
    onConfigSave({ ...config, kanban: { ...config.kanban, cards: newCards } })
  }

  const filterLabels: Record<PriorityFilter, string> = {
    all: 'Alle', high: '● Hoch', medium: '● Mittel', low: '● Niedrig', none: '● Keine'
  }
  const filterColors: Record<PriorityFilter, string> = {
    all: '', high: 'text-red-500', medium: 'text-amber-500', low: 'text-green-500', none: 'text-gray-400'
  }

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* Priority filter bar */}
      <div className="flex items-center gap-1 px-4 py-1.5 border-b border-gray-100 dark:border-gray-800 flex-shrink-0 flex-wrap">
        <span className="text-[10px] text-gray-400 uppercase tracking-wider mr-1">Filter:</span>
        {(['all', 'high', 'medium', 'low', 'none'] as PriorityFilter[]).map(f => (
          <button
            key={f}
            onClick={() => setPriorityFilter(f)}
            className={`px-2 py-0.5 text-xs rounded-md font-medium transition-all
              ${priorityFilter === f
                ? 'bg-gray-800 dark:bg-gray-200 text-white dark:text-gray-900'
                : `text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 ${filterColors[f]}`
              }`}
          >
            {priorityFilter === f ? filterLabels[f] : filterLabels[f]}
          </button>
        ))}
      </div>

      {/* Board columns */}
      <div className="flex gap-4 flex-1 overflow-x-auto pb-4 px-4 pt-2">
        {config.kanban.columns.map((col: KanbanColumn) => {
          const cardNoteIds = Object.entries(config.kanban.cards)
            .filter(([, v]) => v.column === col.id)
            .map(([id]) => id)
          let cards = cardNoteIds.map(id => getNoteById(id)).filter(Boolean) as Note[]
          // Apply card-level priority filter
          if (priorityFilter !== 'all') {
            cards = cards.filter(note => getCardPriority(note.id) === priorityFilter)
          }
          const totalInCol = cardNoteIds.map(id => getNoteById(id)).filter(Boolean).length
          const isOver = dragOverCol === col.id

          return (
            <div
              key={col.id}
              className={`flex flex-col flex-shrink-0 w-64 rounded-2xl transition-colors
                ${isOver ? 'bg-yellow-50 dark:bg-yellow-900/20' : 'bg-gray-50 dark:bg-gray-900/50'}`}
              onDragOver={e => { e.preventDefault(); setDragOverCol(col.id) }}
              onDragLeave={() => setDragOverCol(null)}
              onDrop={e => handleDrop(e, col.id)}
            >
              {/* Column header */}
              <div className="flex items-center gap-2 px-3 py-2.5">
                <span className="text-sm font-semibold text-gray-700 dark:text-gray-200 flex-1">{col.title}</span>
                <span className="text-xs text-gray-400 bg-gray-200 dark:bg-gray-700 rounded-full px-1.5 py-0.5">
                  {priorityFilter !== 'all' ? `${cards.length}/${totalInCol}` : totalInCol}
                </span>
              </div>

              {/* Cards */}
              <div className="flex-1 overflow-y-auto px-2 pb-2 space-y-2 min-h-16">
                {cards.map(note => (
                  <KanbanCard
                    key={note.id}
                    note={note}
                    cardPriority={getCardPriority(note.id)}
                    isDark={isDark}
                    onOpen={() => onNoteOpen(note)}
                    onRemove={() => removeFromBoard(note.id)}
                    onDragStart={e => handleDragStart(e, note.id)}
                    onPriorityChange={p => handleCardPriorityChange(note.id, p)}
                  />
                ))}
                {priorityFilter !== 'all' && cards.length === 0 && totalInCol > 0 && (
                  <p className="text-[10px] text-gray-400 dark:text-gray-600 text-center py-2">
                    {totalInCol} Karte{totalInCol !== 1 ? 'n' : ''} gefiltert
                  </p>
                )}
              </div>

              {/* Add buttons */}
              <div className="px-2 pb-2 space-y-1">
                {notOnBoard.length > 0 && (
                  <div className="relative">
                    <button
                      onClick={() => setShowAddDropdown(showAddDropdown === col.id ? null : col.id)}
                      className="w-full flex items-center justify-center gap-1 px-3 py-1.5 text-xs text-gray-400 dark:text-gray-500 hover:text-gray-600 dark:hover:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-lg transition-colors"
                    >
                      {showAddDropdown === col.id ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                      Notiz hinzufügen
                    </button>
                    {showAddDropdown === col.id && (
                      <div
                        ref={addDropdownRef}
                        className="absolute bottom-full left-0 right-0 mb-1 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl shadow-xl py-1 max-h-48 overflow-y-auto z-20"
                      >
                        {notOnBoard.map(note => (
                          <button
                            key={note.id}
                            onClick={() => addNoteToColumn(note.id, col.id)}
                            className="w-full text-left px-3 py-2 text-xs text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors truncate"
                          >
                            {note.title || note.id}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
                <button
                  onClick={() => onCreateNote(folderPath, col.id)}
                  className="w-full flex items-center justify-center gap-1 px-3 py-1.5 text-xs text-gray-400 dark:text-gray-500 hover:text-gray-600 dark:hover:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-lg transition-colors"
                >
                  <Plus size={12} />
                  Neue Karte
                </button>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

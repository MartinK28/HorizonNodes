import { useState, useRef, useCallback } from 'react'
import { ArrowLeft, LayoutGrid, Kanban, CalendarDays, Plus, X, ChevronDown } from 'lucide-react'

type CardPriority = 'high' | 'medium' | 'low' | 'none'
const PRIO_LABELS: Record<CardPriority, string> = { high: 'Hoch', medium: 'Mittel', low: 'Niedrig', none: 'Keine' }
const PRIO_COLORS: Record<CardPriority, string> = { high: 'text-red-500', medium: 'text-amber-500', low: 'text-green-500', none: 'text-gray-400' }
import { ProjectInfo, ProjectConfig, Note, NoteColor, FolderNode } from '../types'
import KanbanBoard from './KanbanBoard'
import TimelinePlanner from './TimelinePlanner'
import NoteEditor from './NoteEditor'

type ProjectTab = 'kanban' | 'timeline' | 'notes'

interface ProjectDetailProps {
  project: ProjectInfo
  allNotes: Note[]
  isDark: boolean
  onBack: () => void
  onConfigSave: (folderPath: string, config: ProjectConfig) => Promise<void>
  onSaveNote: (data: Partial<Note>) => Promise<Note>
  onDeleteNote: (id: string) => Promise<void>
  onPinNote: (id: string) => Promise<void>
  onArchiveNote: (id: string) => Promise<void>
  onColorChange: (id: string, color: NoteColor) => Promise<void>
  onMoveNote: (id: string, folder: string) => Promise<void>
  onRenameNote: (id: string, newId: string) => Promise<void>
  folderTree: FolderNode | null
  backlinkIndex: Map<string, Note[]>
  notesDir?: string
}

function getProjectNotes(allNotes: Note[], folderPath: string): Note[] {
  return allNotes.filter(n => {
    if (n.archived || n.trashed) return false
    if (folderPath === '') return true
    return n.folder === folderPath || n.folder.startsWith(folderPath + '/')
  })
}

export default function ProjectDetail({
  project,
  allNotes,
  isDark,
  onBack,
  onConfigSave,
  onSaveNote,
  onDeleteNote,
  onPinNote,
  onArchiveNote,
  onColorChange,
  onMoveNote,
  onRenameNote,
  folderTree,
  backlinkIndex,
  notesDir,
}: ProjectDetailProps) {
  const [activeTab, setActiveTab] = useState<ProjectTab>('kanban')
  const [editingNote, setEditingNote] = useState<Note | null>(null)
  const [isNewNote, setIsNewNote] = useState(false)
  const [showPrioPicker, setShowPrioPicker] = useState(false)
  const pendingColumnRef = useRef<string | null>(null)

  const projectNotes = getProjectNotes(allNotes, project.folderPath)
  const title = project.config.title || project.folderName
  const description = project.config.description

  const handleConfigSave = (config: ProjectConfig) => onConfigSave(project.folderPath, config)

  const handleEditorCardPriorityChange = useCallback((priority: CardPriority) => {
    if (!editingNote?.id) return
    const existing = project.config.kanban.cards[editingNote.id] ?? { column: project.config.kanban.columns[0]?.id ?? '' }
    const newCards = { ...project.config.kanban.cards, [editingNote.id]: { ...existing, priority } }
    handleConfigSave({ ...project.config, kanban: { ...project.config.kanban, cards: newCards } })
    setShowPrioPicker(false)
  }, [editingNote, project.config])

  const handleNoteOpen = useCallback((note: Note) => {
    setEditingNote(note)
    setIsNewNote(false)
  }, [])

  const handleCreateNote = useCallback((_folderPath: string, targetColumn: string) => {
    pendingColumnRef.current = targetColumn
    const blank: Note = {
      id: '', filePath: '', folder: _folderPath,
      title: '', content: '', tags: [],
      color: 'default', pinned: false, archived: false, trashed: false,
      created: new Date().toISOString(),
      modified: new Date().toISOString(),
    }
    setEditingNote(blank)
    setIsNewNote(true)
  }, [])

  const handleCreateNoteInNotesTab = useCallback(() => {
    const blank: Note = {
      id: '', filePath: '', folder: project.folderPath,
      title: '', content: '', tags: [],
      color: 'default', pinned: false, archived: false, trashed: false,
      created: new Date().toISOString(),
      modified: new Date().toISOString(),
    }
    setEditingNote(blank)
    setIsNewNote(true)
  }, [project.folderPath])

  const handleEditorSave = useCallback(async (data: Partial<Note>) => {
    const saved = await onSaveNote(data)
    setEditingNote(saved)
    setIsNewNote(false)
    // If created from kanban, add to config
    if (pendingColumnRef.current && saved.id) {
      const col = pendingColumnRef.current
      pendingColumnRef.current = null
      const newCards = { ...project.config.kanban.cards, [saved.id]: { column: col } }
      await handleConfigSave({ ...project.config, kanban: { ...project.config.kanban, cards: newCards } })
    }
  }, [onSaveNote, project.config])

  const handleEditorDelete = useCallback(async (id: string) => {
    await onDeleteNote(id)
    setEditingNote(null)
    setIsNewNote(false)
  }, [onDeleteNote])

  const handleEditorClose = useCallback(() => {
    setEditingNote(null)
    setIsNewNote(false)
    setShowPrioPicker(false)
    pendingColumnRef.current = null
  }, [])

  const tabs: { id: ProjectTab; label: string; icon: React.ReactNode }[] = [
    { id: 'kanban', label: 'Kanban', icon: <Kanban size={14} /> },
    { id: 'timeline', label: 'Timeline', icon: <CalendarDays size={14} /> },
    { id: 'notes', label: `Notizen (${projectNotes.length})`, icon: <LayoutGrid size={14} /> },
  ]

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* Header */}
      <div className="flex items-center gap-3 px-4 py-3 border-b border-gray-100 dark:border-gray-800 flex-shrink-0 bg-white dark:bg-gray-950">
        <button
          onClick={onBack}
          className="flex items-center gap-1 text-sm text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 transition-colors"
        >
          <ArrowLeft size={16} />
          Projekte
        </button>
        <span className="text-gray-300 dark:text-gray-600">/</span>
        <div className="flex-1 min-w-0">
          <h1 className="text-base font-semibold text-gray-800 dark:text-gray-100 truncate">{title}</h1>
          {description && (
            <p className="text-xs text-gray-400 dark:text-gray-500 truncate">{description}</p>
          )}
        </div>

        {/* Tab switcher */}
        <div className="flex items-center bg-gray-100 dark:bg-gray-800 rounded-lg p-0.5 gap-0.5">
          {tabs.map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium transition-all
                ${activeTab === tab.id
                  ? 'bg-white dark:bg-gray-700 text-gray-800 dark:text-gray-100 shadow-sm'
                  : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300'
                }`}
            >
              {tab.icon}
              <span className="hidden sm:block">{tab.label}</span>
            </button>
          ))}
        </div>

        {/* Card priority picker — shown when editing a note that's on the board */}
        {editingNote?.id && project.config.kanban.cards[editingNote.id] && (
          <div className="relative">
            {(() => {
              const prio = (project.config.kanban.cards[editingNote.id]?.priority ?? 'none') as CardPriority
              return (
                <>
                  <button
                    onClick={() => setShowPrioPicker(v => !v)}
                    className={`flex items-center gap-1 text-xs px-2.5 py-1 rounded-lg border transition-colors
                      ${prio !== 'none'
                        ? 'border-current bg-gray-50 dark:bg-gray-800'
                        : 'border-gray-200 dark:border-gray-700 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800'
                      } ${PRIO_COLORS[prio]}`}
                    title="Kanban-Priorität"
                  >
                    <span>●</span>
                    <span className="font-medium">{PRIO_LABELS[prio]}</span>
                    <ChevronDown size={11} />
                  </button>
                  {showPrioPicker && (
                    <div className="absolute top-full right-0 mt-1 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl shadow-xl py-1 z-30 min-w-28">
                      {(['high', 'medium', 'low', 'none'] as CardPriority[]).map(p => (
                        <button
                          key={p}
                          onClick={() => handleEditorCardPriorityChange(p)}
                          className={`w-full text-left px-3 py-1.5 text-xs hover:bg-gray-50 dark:hover:bg-gray-800 flex items-center gap-1.5
                            ${prio === p ? 'font-semibold' : ''} ${PRIO_COLORS[p]}`}
                        >
                          ● {PRIO_LABELS[p]}
                        </button>
                      ))}
                    </div>
                  )}
                </>
              )
            })()}
          </div>
        )}

        {editingNote && (
          <button
            onClick={handleEditorClose}
            className="flex items-center gap-1 text-xs text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 px-2 py-1 rounded-md hover:bg-gray-100 dark:hover:bg-gray-800"
            title="Editor schließen"
          >
            <X size={14} />
          </button>
        )}
      </div>

      {/* Split content */}
      <div className="flex flex-1 overflow-hidden">
        {/* Left: board/tabs */}
        <div className={`flex flex-col overflow-hidden transition-all ${editingNote ? 'w-1/2 flex-shrink-0 border-r border-gray-200 dark:border-gray-700' : 'flex-1'}`}>
          {activeTab === 'kanban' && (
            <KanbanBoard
              config={project.config}
              folderPath={project.folderPath}
              allNotes={allNotes}
              isDark={isDark}
              onNoteOpen={handleNoteOpen}
              onConfigSave={handleConfigSave}
              onCreateNote={handleCreateNote}
            />
          )}
          {activeTab === 'timeline' && (
            <TimelinePlanner
              config={project.config}
              projectNotes={projectNotes}
              isDark={isDark}
              onConfigSave={handleConfigSave}
              onNoteOpen={handleNoteOpen}
            />
          )}
          {activeTab === 'notes' && (
            <div className="flex flex-col h-full overflow-hidden">
              <div className="flex items-center justify-between px-4 py-2 border-b border-gray-100 dark:border-gray-800 flex-shrink-0">
                <span className="text-xs text-gray-500 dark:text-gray-400">{projectNotes.length} Notizen</span>
                <button
                  onClick={handleCreateNoteInNotesTab}
                  className="flex items-center gap-1 px-2.5 py-1 text-xs bg-yellow-400 hover:bg-yellow-500 text-gray-900 font-medium rounded-lg transition-colors"
                >
                  <Plus size={12} />
                  Neue Notiz
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-4">
                {projectNotes.length === 0 ? (
                  <div className="flex flex-col items-center justify-center h-full text-gray-400 dark:text-gray-500 gap-2">
                    <span className="text-3xl">📝</span>
                    <p className="text-sm">Keine Notizen in diesem Projekt.</p>
                    <button
                      onClick={handleCreateNoteInNotesTab}
                      className="mt-2 flex items-center gap-1 px-3 py-1.5 text-sm bg-yellow-400 hover:bg-yellow-500 text-gray-900 font-medium rounded-lg transition-colors"
                    >
                      <Plus size={13} />
                      Erste Notiz erstellen
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {projectNotes.map(note => {
                      const cardStatus = project.config.kanban.cards[note.id]
                      const col = cardStatus
                        ? project.config.kanban.columns.find(c => c.id === cardStatus.column)
                        : undefined
                      const isActive = editingNote?.id === note.id
                      return (
                        <button
                          key={note.id}
                          onClick={() => handleNoteOpen(note)}
                          className={`text-left border rounded-xl p-3 hover:border-yellow-300 dark:hover:border-yellow-700 hover:shadow-md transition-all
                            ${isActive
                              ? 'bg-yellow-50 dark:bg-yellow-900/20 border-yellow-300 dark:border-yellow-700'
                              : 'bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700'
                            }`}
                        >
                          <p className="text-sm font-medium text-gray-800 dark:text-gray-100 truncate">
                            {note.title || note.id}
                          </p>
                          {note.tags.length > 0 && (
                            <div className="flex flex-wrap gap-1 mt-1.5">
                              {note.tags.slice(0, 3).map(tag => (
                                <span key={tag} className="text-[10px] px-1.5 py-0.5 rounded-full bg-gray-100 dark:bg-gray-700 text-gray-500 dark:text-gray-400">
                                  {tag}
                                </span>
                              ))}
                            </div>
                          )}
                          {col && (
                            <span className="mt-2 inline-block text-[10px] px-2 py-0.5 rounded-full bg-yellow-100 dark:bg-yellow-900/30 text-yellow-700 dark:text-yellow-300">
                              {col.title}
                            </span>
                          )}
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Right: inline editor */}
        {editingNote && (
          <div className="flex-1 overflow-hidden bg-white dark:bg-gray-950">
            <NoteEditor
              note={editingNote}
              isNew={isNewNote}
              isDark={isDark}
              mode="inline"
              onSave={handleEditorSave}
              onClose={handleEditorClose}
              onDelete={handleEditorDelete}
              onPin={onPinNote}
              onArchive={onArchiveNote}
              onColorChange={onColorChange}
              folderTree={folderTree}
              onMove={onMoveNote}
              onRenameNote={onRenameNote}
              allNotes={allNotes}
              backlinkIndex={backlinkIndex}
              onOpenNote={handleNoteOpen}
              notesDir={notesDir}
            />
          </div>
        )}
      </div>
    </div>
  )
}

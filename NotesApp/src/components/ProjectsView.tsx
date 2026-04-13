import { useState } from 'react'
import { Plus, FolderKanban, Kanban, CalendarDays } from 'lucide-react'
import { ProjectInfo, ProjectConfig, Note, NoteColor, FolderNode } from '../types'
import ProjectDetail from './ProjectDetail'

interface ProjectsViewProps {
  projects: ProjectInfo[]
  allNotes: Note[]
  isDark: boolean
  onConfigSave: (folderPath: string, config: ProjectConfig) => Promise<void>
  onCreateProject: (name: string) => Promise<void>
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


function ProjectCard({
  project,
  noteCount,
  onOpen,
}: {
  project: ProjectInfo
  noteCount: number
  onOpen: () => void
}) {
  const title = project.config.title || project.folderName
  const description = project.config.description
  const cardCount = Object.keys(project.config.kanban.cards).length
  const timelineCount = project.config.timeline.length
  const doneCards = Object.values(project.config.kanban.cards)
    .filter(c => c.column === 'done').length
  const pct = cardCount > 0 ? Math.round((doneCards / cardCount) * 100) : 0

  return (
    <button
      onClick={onOpen}
      className="text-left bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-2xl p-4 hover:border-yellow-300 dark:hover:border-yellow-700 hover:shadow-lg transition-all group"
    >
      <div className="flex items-start justify-between gap-2 mb-2">
        <div className="flex items-center gap-2">
          <FolderKanban size={18} className="text-yellow-500 flex-shrink-0 mt-0.5" />
          <h3 className="font-semibold text-gray-800 dark:text-gray-100 group-hover:text-yellow-700 dark:group-hover:text-yellow-300 transition-colors">
            {title}
          </h3>
        </div>
      </div>

      {description && (
        <p className="text-xs text-gray-500 dark:text-gray-400 mb-3 line-clamp-2">{description}</p>
      )}

      {cardCount > 0 && (
        <div className="mb-3">
          <div className="flex items-center justify-between mb-1">
            <span className="text-[10px] text-gray-400">Fortschritt</span>
            <span className="text-[10px] text-gray-400">{doneCards}/{cardCount}</span>
          </div>
          <div className="h-1.5 bg-gray-100 dark:bg-gray-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-yellow-400 rounded-full transition-all"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
      )}

      <div className="flex items-center gap-3 text-xs text-gray-400 dark:text-gray-500">
        <span className="flex items-center gap-1">
          <Kanban size={11} />
          {cardCount} Karten
        </span>
        <span className="flex items-center gap-1">
          <CalendarDays size={11} />
          {timelineCount} Events
        </span>
        <span>{noteCount} Notizen</span>
      </div>

      {project.folderPath && (
        <div className="mt-2 text-[10px] text-gray-300 dark:text-gray-600 truncate">
          📁 {project.folderPath}
        </div>
      )}
    </button>
  )
}

export default function ProjectsView({
  projects,
  allNotes,
  isDark,
  onConfigSave,
  onCreateProject,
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
}: ProjectsViewProps) {
  const [selectedProject, setSelectedProject] = useState<ProjectInfo | null>(null)
  const [showNewProject, setShowNewProject] = useState(false)
  const [newProjectName, setNewProjectName] = useState('')
  const [creating, setCreating] = useState(false)

  // Find the updated project config from projects list when coming back
  const activeProject = selectedProject
    ? (projects.find(p => p.folderPath === selectedProject.folderPath) ?? selectedProject)
    : null

  const getNoteCount = (project: ProjectInfo) => allNotes.filter(n => {
    if (n.archived || n.trashed) return false
    if (project.folderPath === '') return true
    return n.folder === project.folderPath || n.folder.startsWith(project.folderPath + '/')
  }).length

  const handleCreateProject = async () => {
    const name = newProjectName.trim()
    if (!name) return
    setCreating(true)
    try {
      await onCreateProject(name)
      setNewProjectName('')
      setShowNewProject(false)
    } finally {
      setCreating(false)
    }
  }

  if (activeProject) {
    return (
      <ProjectDetail
        project={activeProject}
        allNotes={allNotes}
        isDark={isDark}
        onBack={() => setSelectedProject(null)}
        onConfigSave={onConfigSave}
        onSaveNote={onSaveNote}
        onDeleteNote={onDeleteNote}
        onPinNote={onPinNote}
        onArchiveNote={onArchiveNote}
        onColorChange={onColorChange}
        onMoveNote={onMoveNote}
        onRenameNote={onRenameNote}
        folderTree={folderTree}
        backlinkIndex={backlinkIndex}
        notesDir={notesDir}
      />
    )
  }

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* Header */}
      <div className="flex items-center gap-3 px-4 py-3 border-b border-gray-100 dark:border-gray-800 flex-shrink-0">
        <h1 className="text-base font-semibold text-gray-800 dark:text-gray-100 flex-1">Projekte</h1>
        <button
          onClick={() => setShowNewProject(v => !v)}
          className="flex items-center gap-1.5 px-3 py-1.5 text-sm bg-yellow-400 hover:bg-yellow-500 text-gray-900 font-medium rounded-lg transition-colors"
        >
          <Plus size={14} />
          Neues Projekt
        </button>
      </div>

      {/* New project form */}
      {showNewProject && (
        <div className="px-4 py-3 bg-yellow-50 dark:bg-yellow-900/10 border-b border-yellow-200 dark:border-yellow-900/30 flex items-center gap-2 flex-shrink-0">
          <input
            type="text"
            autoFocus
            placeholder="Projektname (= Ordnername)"
            value={newProjectName}
            onChange={e => setNewProjectName(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter') handleCreateProject()
              if (e.key === 'Escape') { setShowNewProject(false); setNewProjectName('') }
            }}
            className="flex-1 text-sm px-3 py-1.5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg outline-none text-gray-800 dark:text-gray-200 placeholder-gray-400"
          />
          <button
            onClick={handleCreateProject}
            disabled={!newProjectName.trim() || creating}
            className="px-3 py-1.5 text-sm bg-yellow-400 hover:bg-yellow-500 disabled:opacity-50 text-gray-900 font-medium rounded-lg transition-colors"
          >
            {creating ? '…' : 'Erstellen'}
          </button>
          <button
            onClick={() => { setShowNewProject(false); setNewProjectName('') }}
            className="px-3 py-1.5 text-sm text-gray-500 hover:text-gray-700 dark:hover:text-gray-300"
          >
            Abbrechen
          </button>
        </div>
      )}

      {/* Project grid */}
      <div className="flex-1 overflow-y-auto p-4">
        {projects.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full gap-4 text-gray-400 dark:text-gray-500">
            <FolderKanban size={48} className="opacity-30" />
            <div className="text-center">
              <p className="font-medium text-gray-600 dark:text-gray-300 mb-1">Noch keine Projekte</p>
              <p className="text-sm">Erstelle ein neues Projekt – es wird als Ordner in deinen Notizen angelegt.</p>
            </div>
            <button
              onClick={() => setShowNewProject(true)}
              className="flex items-center gap-1.5 px-4 py-2 text-sm bg-yellow-400 hover:bg-yellow-500 text-gray-900 font-medium rounded-lg transition-colors"
            >
              <Plus size={14} />
              Erstes Projekt erstellen
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {projects.map(project => (
              <ProjectCard
                key={project.folderPath}
                project={project}
                noteCount={getNoteCount(project)}
                onOpen={() => setSelectedProject(project)}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

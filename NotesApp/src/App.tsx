import { useState, useEffect, useCallback, useMemo } from 'react'
import { Note, AppSettings, NoteColor, FolderNode, NoteRef, AppView, ActiveView, ProjectInfo, ProjectConfig } from './types'
import { api } from './api'
import Header from './components/Header'
import Sidebar from './components/Sidebar'
import NoteGrid from './components/NoteGrid'
import NoteEditor from './components/NoteEditor'
import SettingsPanel from './components/SettingsPanel'
import FileTree from './components/FileTree'
import FolderNoteList from './components/FolderNoteList'
import GraphView from './components/GraphView'
import TasksView from './components/TasksView'
import ProjectsView from './components/ProjectsView'
import { buildBacklinkIndex } from './utils/backlinks'
import { aggregateTasks, toggleTaskInContent } from './utils/tasks'


export default function App() {
  // ── Core state ───────────────────────────────────────────────
  const [notes, setNotes] = useState<Note[]>([])
  const [settings, setSettings] = useState<AppSettings>({
    notesDir: '', theme: 'system', viewMode: 'grid', graphOpenMode: 'notes', taskInboxId: 'aufgaben',
  })
  const [isLoading, setIsLoading] = useState(true)
  const [isDark, setIsDark] = useState(false)

  // ── Karten view ──────────────────────────────────────────────
  const [searchQuery, setSearchQuery] = useState('')
  const [activeView, setActiveView] = useState<ActiveView>('notes')
  const [activeTag, setActiveTag] = useState<string | null>(null)

  // ── Ordner view ──────────────────────────────────────────────
  const [appView, setAppView] = useState<AppView>('notes')
  const [folderTree, setFolderTree] = useState<FolderNode | null>(null)
  const [selectedFolderPath, setSelectedFolderPath] = useState<string>('')
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null)

  // ── Editor ───────────────────────────────────────────────────
  const [editingNote, setEditingNote] = useState<Note | null>(null)
  const [isNewNote, setIsNewNote] = useState(false)

  // ── Panels ───────────────────────────────────────────────────
  const [showSettings, setShowSettings] = useState(false)
  const [sidebarOpen, setSidebarOpen] = useState(true)

  // ── Projects ─────────────────────────────────────────────────
  const [projects, setProjects] = useState<ProjectInfo[]>([])

  // ── Init ─────────────────────────────────────────────────────
  useEffect(() => { loadAll() }, [])

  useEffect(() => {
    if (settings.theme === 'dark') {
      document.documentElement.classList.add('dark'); setIsDark(true)
    } else if (settings.theme === 'light') {
      document.documentElement.classList.remove('dark'); setIsDark(false)
    } else {
      const dark = window.matchMedia('(prefers-color-scheme: dark)').matches
      document.documentElement.classList.toggle('dark', dark); setIsDark(dark)
    }
  }, [settings.theme])

  const loadAll = async () => {
    try {
      const [notesData, settingsData] = await Promise.all([
        api.notes.getAll(),
        api.settings.get(),
      ])
      setNotes(notesData)
      setSettings(settingsData)
      await refreshFolderTree()
      await loadProjects()
    } catch (err) {
      console.error('Fehler beim Laden:', err)
    } finally {
      setIsLoading(false)
    }
  }

  const loadProjects = async () => {
    try {
      const data = await api.projects.list()
      setProjects(data)
    } catch (err) {
      console.error('Projekte laden fehlgeschlagen:', err)
    }
  }

  const refreshFolderTree = async () => {
    try {
      const tree = await api.folders.getTree()
      setFolderTree(tree)
    } catch (err) {
      console.error('Folder tree error:', err)
    }
  }

  // ── Note CRUD ────────────────────────────────────────────────
  const saveNote = useCallback(async (noteData: Partial<Note>): Promise<Note> => {
    const saved = await api.notes.save(noteData)
    setNotes(prev => {
      const exists = prev.find(n => n.id === saved.id)
      return exists ? prev.map(n => n.id === saved.id ? saved : n) : [saved, ...prev]
    })
    await refreshFolderTree()
    return saved
  }, [])

  const deleteNote = useCallback(async (id: string) => {
    const note = notes.find(n => n.id === id)
    if (!note) return
    if (note.trashed) {
      await api.notes.delete(id)
      setNotes(prev => prev.filter(n => n.id !== id))
    } else {
      await saveNote({ ...note, trashed: true, archived: false })
    }
    if (selectedNoteId === id) { setSelectedNoteId(null); setEditingNote(null) }
    await refreshFolderTree()
  }, [notes, saveNote, selectedNoteId])

  const restoreNote = useCallback(async (id: string) => {
    const note = notes.find(n => n.id === id)
    if (note) await saveNote({ ...note, trashed: false, archived: false })
  }, [notes, saveNote])

  const archiveNote = useCallback(async (id: string) => {
    const note = notes.find(n => n.id === id)
    if (note) await saveNote({ ...note, archived: !note.archived, trashed: false })
  }, [notes, saveNote])

  const pinNote = useCallback(async (id: string) => {
    const note = notes.find(n => n.id === id)
    if (note) await saveNote({ ...note, pinned: !note.pinned })
  }, [notes, saveNote])

  const changeColor = useCallback(async (id: string, color: NoteColor) => {
    const note = notes.find(n => n.id === id)
    if (note) await saveNote({ ...note, color })
  }, [notes, saveNote])

  const emptyTrash = useCallback(async () => {
    const trashed = notes.filter(n => n.trashed)
    await Promise.all(trashed.map(n => api.notes.delete(n.id)))
    setNotes(prev => prev.filter(n => !n.trashed))
  }, [notes])

  const moveNote = useCallback(async (noteId: string, targetFolder: string) => {
    const updated = await api.notes.move({ id: noteId, targetFolder })
    setNotes(prev => prev.map(n => n.id === noteId ? updated as Note : n))
    if (selectedNoteId === noteId) setEditingNote(updated as Note)
    await refreshFolderTree()
  }, [selectedNoteId])

  const renameNote = useCallback(async (noteId: string, newId: string) => {
    const updated = await api.notes.rename({ id: noteId, newId })
    setNotes(prev => prev.map(n => n.id === noteId ? updated as Note : n))
    if (selectedNoteId === noteId) {
      setSelectedNoteId(updated.id)
      setEditingNote(updated as Note)
    }
    await refreshFolderTree()
  }, [selectedNoteId])

  // ── Folder operations ────────────────────────────────────────
  const createFolder = useCallback(async (parentPath: string, name: string) => {
    await api.folders.create({ name, parentPath })
    await refreshFolderTree()
  }, [])

  const renameFolder = useCallback(async (oldPath: string, newName: string) => {
    await api.folders.rename({ oldPath, newName })
    // Update folder refs in notes
    await loadAll()
  }, [])

  const deleteFolder = useCallback(async (folderPath: string) => {
    await api.folders.delete({ folderPath, mode: 'trash' })
    await loadAll()
  }, [])

  // ── Editor ───────────────────────────────────────────────────
  const openNote = useCallback((note: Note) => {
    setEditingNote(note); setIsNewNote(false)
    setSelectedNoteId(note.id)
  }, [])

  const openNoteFromGraph = useCallback((note: Note) => {
    setEditingNote(note); setIsNewNote(false)
    setSelectedNoteId(note.id)
    const target = settings.graphOpenMode ?? 'notes'
    if (target === 'folders') setSelectedFolderPath(note.folder ?? '')
    setAppView(target)
  }, [settings.graphOpenMode])

  const openNoteFromRef = useCallback((ref: NoteRef) => {
    const full = notes.find(n => n.id === ref.id)
    if (full) { setEditingNote(full); setIsNewNote(false); setSelectedNoteId(full.id) }
  }, [notes])

  const createNewNote = useCallback((folderPath?: string) => {
    const folder = folderPath !== undefined
      ? folderPath
      : (appView === 'folders' ? selectedFolderPath : '')
    const blank: Note = {
      id: '', filePath: '', folder,
      title: '', content: '', tags: [],
      color: 'default', pinned: false,
      archived: activeView === 'archive',
      trashed: false,
      created: new Date().toISOString(),
      modified: new Date().toISOString(),
    }
    setEditingNote(blank); setIsNewNote(true)
  }, [appView, selectedFolderPath, activeView])

  const closeEditor = useCallback(() => {
    setEditingNote(null); setIsNewNote(false)
  }, [])

  const handleEditorSave = useCallback(async (noteData: Partial<Note>) => {
    const saved = await saveNote(noteData)
    setEditingNote(saved); setIsNewNote(false)
    setSelectedNoteId(saved.id)
  }, [saveNote])

  // ── Settings ─────────────────────────────────────────────────
  const updateSettings = useCallback(async (newSettings: Partial<AppSettings>) => {
    const updated = await api.settings.set(newSettings)
    setSettings(updated)
    if (newSettings.notesDir) await loadAll()
  }, [])

  const toggleTheme = useCallback(() => {
    updateSettings({ theme: isDark ? 'light' : 'dark' })
  }, [isDark, updateSettings])

  // ── Projects ─────────────────────────────────────────────────
  const handleProjectConfigSave = useCallback(async (folderPath: string, config: ProjectConfig) => {
    await api.projects.saveConfig(folderPath, config)
    setProjects(prev => prev.map(p => p.folderPath === folderPath ? { ...p, config } : p))
  }, [])

  const handleCreateProject = useCallback(async (name: string) => {
    await api.folders.create({ name, parentPath: '' })
    const defaultConfig: ProjectConfig = {
      title: name,
      kanban: {
        columns: [
          { id: 'backlog', title: 'Backlog' },
          { id: 'todo', title: 'Todo' },
          { id: 'doing', title: 'In Bearbeitung' },
          { id: 'review', title: 'Review' },
          { id: 'done', title: 'Erledigt' },
        ],
        cards: {},
      },
      timeline: [],
    }
    await api.projects.saveConfig(name, defaultConfig)
    await loadProjects()
    await refreshFolderTree()
  }, [])


  // ── Derived: Karten view ─────────────────────────────────────
  // System notes (e.g. inbox) are hidden from regular views
  const systemNoteIds = useMemo(() => new Set([settings.taskInboxId ?? 'aufgaben']), [settings.taskInboxId])

  const allTags = useMemo(() => {
    const s = new Set<string>()
    notes.filter(n => !systemNoteIds.has(n.id)).forEach(n => n.tags.forEach(t => s.add(t)))
    return Array.from(s).sort()
  }, [notes, systemNoteIds])

  const backlinkIndex = useMemo(() => buildBacklinkIndex(notes), [notes])

  // ── Tasks ─────────────────────────────────────────────────────
  const allTasks = useMemo(() => aggregateTasks(notes), [notes])

  const handleTaskUpdate = useCallback(async (noteId: string, lineIndex: number, newRawText: string) => {
    const note = notes.find(n => n.id === noteId)
    if (!note) return
    const lines = note.content.split('\n')
    if (lineIndex < 0 || lineIndex >= lines.length) return
    const line = lines[lineIndex]
    const prefixMatch = line.match(/^(\s*- \[[ xX]\] )/)
    if (prefixMatch) {
      lines[lineIndex] = prefixMatch[1] + newRawText
      await saveNote({ ...note, content: lines.join('\n') })
    }
  }, [notes, saveNote])

  const handleTaskToggle = useCallback(async (noteId: string, lineIndex: number) => {
    const note = notes.find(n => n.id === noteId)
    if (!note) return
    const newContent = toggleTaskInContent(note.content, lineIndex)
    await saveNote({ ...note, content: newContent })
  }, [notes, saveNote])

  const handleQuickTaskAdd = useCallback(async (text: string) => {
    const inboxId = settings.taskInboxId ?? 'aufgaben'
    let inbox = notes.find(n => n.id === inboxId && !n.trashed)
    if (!inbox) {
      // Auto-create inbox note
      inbox = await saveNote({
        id: inboxId, filePath: '', folder: '',
        title: 'Aufgaben', content: `- [ ] ${text}`,
        tags: [], color: 'default', pinned: false,
        archived: false, trashed: false,
        created: new Date().toISOString(),
        modified: new Date().toISOString(),
      })
    } else {
      const newContent = inbox.content
        ? inbox.content + `\n- [ ] ${text}`
        : `- [ ] ${text}`
      await saveNote({ ...inbox, content: newContent })
    }
  }, [notes, settings.taskInboxId, saveNote])

  // ── Reminder hook ─────────────────────────────────────────────
  useEffect(() => {
    const checkReminders = () => {
      const today = new Date().toISOString().slice(0, 10)
      let notified: string[] = []
      try { notified = JSON.parse(localStorage.getItem('notifiedTasks') ?? '[]') } catch {}
      const due = allTasks.filter(t =>
        !t.checked && t.dueDate && t.dueDate.slice(0, 10) <= today && !notified.includes(t.id)
      )
      if (due.length > 0) {
        api.notifications.show({
          title: `${due.length} Aufgabe${due.length !== 1 ? 'n' : ''} fällig`,
          body: due.slice(0, 3).map(t => t.displayText).join('\n'),
        })
        localStorage.setItem('notifiedTasks', JSON.stringify([...notified, ...due.map(t => t.id)]))
      }
    }
    checkReminders()
    const interval = setInterval(checkReminders, 5 * 60 * 1000)
    return () => clearInterval(interval)
  }, [allTasks])

  const filteredNotes = useMemo(() => {
    let result = notes
    if (activeView === 'notes') result = result.filter(n => !n.archived && !n.trashed && !systemNoteIds.has(n.id))
    else if (activeView === 'archive') result = result.filter(n => n.archived && !n.trashed && !systemNoteIds.has(n.id))
    else if (activeView === 'trash') result = result.filter(n => n.trashed && !systemNoteIds.has(n.id))
    else if (activeView === 'system') result = result.filter(n => systemNoteIds.has(n.id))
    if (activeTag) result = result.filter(n => n.tags.includes(activeTag))
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase()
      result = result.filter(n =>
        n.title.toLowerCase().includes(q) ||
        n.content.toLowerCase().includes(q) ||
        n.tags.some(t => t.toLowerCase().includes(q))
      )
    }
    return result.sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1
      return new Date(b.modified).getTime() - new Date(a.modified).getTime()
    })
  }, [notes, activeView, activeTag, searchQuery])

  // ── Render ───────────────────────────────────────────────────
  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-screen bg-white dark:bg-gray-950">
        <div className="text-center">
          <div className="w-10 h-10 border-4 border-yellow-400 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-gray-500 dark:text-gray-400 text-sm">Lade Notizen…</p>
        </div>
      </div>
    )
  }

  const pinnedNotes = filteredNotes.filter(n => n.pinned)
  const unpinnedNotes = filteredNotes.filter(n => !n.pinned)

  return (
    <div className="flex flex-col h-screen bg-white dark:bg-gray-950 text-gray-900 dark:text-gray-100 overflow-hidden">
      <Header
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onToggleSidebar={() => setSidebarOpen(v => !v)}
        onToggleTheme={toggleTheme}
        onOpenSettings={() => setShowSettings(true)}
        isDark={isDark}
        appView={appView}
        onAppViewChange={setAppView}
        showSearch={appView === 'notes' || appView === 'folders'}
      />

      <div className="flex flex-1 overflow-hidden">
        {/* ── Karten view ───────────────────────────── */}
        {appView === 'notes' && (
          <>
            <Sidebar
              open={sidebarOpen}
              activeView={activeView}
              activeTag={activeTag}
              tags={allTags}
              systemNoteCount={notes.filter(n => systemNoteIds.has(n.id)).length}
              onViewChange={v => { setActiveView(v); setActiveTag(null) }}
              onTagSelect={tag => { setActiveTag(tag === activeTag ? null : tag); setActiveView('notes') }}
            />
            <main className="flex-1 overflow-y-auto">
              <NoteGrid
                pinnedNotes={pinnedNotes}
                unpinnedNotes={unpinnedNotes}
                activeView={activeView}
                viewMode={settings.viewMode}
                isDark={isDark}
                searchQuery={searchQuery}
                onOpen={openNote}
                onPin={pinNote}
                onArchive={archiveNote}
                onDelete={deleteNote}
                onRestore={restoreNote}
                onColorChange={changeColor}
                onCreateNew={() => createNewNote()}
                onEmptyTrash={emptyTrash}
              />
            </main>
          </>
        )}

        {/* ── Ordner view ───────────────────────────── */}
        {appView === 'folders' && (
          <>
            {/* File tree sidebar */}
            {sidebarOpen && folderTree && (
              <div className="w-64 flex-shrink-0 border-r border-gray-100 dark:border-gray-800 bg-white dark:bg-gray-950 overflow-hidden">
                <FileTree
                  tree={folderTree}
                  selectedNotePath={editingNote?.filePath ?? null}
                  selectedFolderPath={selectedFolderPath}
                  isDark={isDark}
                  projectFolderPaths={new Set(projects.map(p => p.folderPath).filter(Boolean))}
                  onNoteSelect={openNoteFromRef}
                  onFolderSelect={setSelectedFolderPath}
                  onCreateNote={createNewNote}
                  onCreateFolder={createFolder}
                  onRenameFolder={renameFolder}
                  onDeleteFolder={deleteFolder}
                  onMoveNote={moveNote}
                  onRenameNote={renameNote}
                  onDeleteNote={deleteNote}
                />
              </div>
            )}

            {/* Note list panel */}
            <div className="w-72 flex-shrink-0 overflow-hidden">
              <FolderNoteList
                allNotes={notes}
                folderTree={folderTree}
                selectedFolderPath={selectedFolderPath}
                isDark={isDark}
                selectedNoteId={selectedNoteId}
                searchQuery={searchQuery}
                onNoteSelect={openNote}
                onCreateNote={createNewNote}
                onMoveNote={moveNote}
                onRenameNote={renameNote}
                onDeleteNote={deleteNote}
                onPinNote={pinNote}
                onArchiveNote={archiveNote}
              />
            </div>

            {/* Editor / empty state */}
            <div className="flex-1 overflow-hidden bg-white dark:bg-gray-950">
              {editingNote ? (
                <NoteEditor
                  note={editingNote}
                  isNew={isNewNote}
                  isDark={isDark}
                  mode="inline"
                  onSave={handleEditorSave}
                  onClose={closeEditor}
                  onDelete={deleteNote}
                  onPin={pinNote}
                  onArchive={archiveNote}
                  onColorChange={changeColor}
                  folderTree={folderTree}
                  onMove={moveNote}
                  onRenameNote={renameNote}
                  allNotes={notes}
                  backlinkIndex={backlinkIndex}
                  onOpenNote={openNote}
                  notesDir={settings.notesDir}
                />
              ) : (
                <div className="flex flex-col items-center justify-center h-full text-center p-12">
                  <div className="text-6xl mb-4 opacity-10 select-none">📝</div>
                  <p className="text-gray-400 dark:text-gray-600 font-medium">
                    Wähle eine Notiz aus
                  </p>
                  <p className="text-gray-300 dark:text-gray-700 text-sm mt-1">
                    oder erstelle eine neue
                  </p>
                  <button
                    onClick={() => createNewNote(selectedFolderPath)}
                    className="mt-4 px-4 py-2 text-sm bg-yellow-400 hover:bg-yellow-500 text-gray-900 rounded-lg font-medium transition-colors"
                  >
                    + Neue Notiz
                  </button>
                </div>
              )}
            </div>
          </>
        )}

        {/* ── Graph view ────────────────────────── */}
        {appView === 'graph' && (
          <GraphView
            notes={notes}
            backlinkIndex={backlinkIndex}
            isDark={isDark}
            onNoteOpen={openNoteFromGraph}
          />
        )}

        {/* ── Tasks view ────────────────────────── */}
        {appView === 'tasks' && (
          <div className="flex-1 overflow-hidden">
            <TasksView
              notes={notes}
              isDark={isDark}
              projects={projects}
              onNoteOpen={(note) => { openNote(note); setAppView('notes') }}
              onTaskToggle={handleTaskToggle}
              onTaskUpdate={handleTaskUpdate}
              onQuickAdd={handleQuickTaskAdd}
              inboxNoteId={settings.taskInboxId ?? 'aufgaben'}
            />
          </div>
        )}

        {/* ── Projects view ─────────────────────── */}
        {appView === 'projects' && (
          <div className="flex-1 overflow-hidden">
            <ProjectsView
              projects={projects}
              allNotes={notes}
              isDark={isDark}
              onConfigSave={handleProjectConfigSave}
              onCreateProject={handleCreateProject}
              onSaveNote={saveNote}
              onDeleteNote={deleteNote}
              onPinNote={pinNote}
              onArchiveNote={archiveNote}
              onColorChange={changeColor}
              onMoveNote={moveNote}
              onRenameNote={renameNote}
              folderTree={folderTree}
              backlinkIndex={backlinkIndex}
              notesDir={settings.notesDir}
            />
          </div>
        )}
      </div>

      {/* Modal editor (Karten view only) */}
      {appView === 'notes' && editingNote !== null && (
        <NoteEditor
          note={editingNote}
          isNew={isNewNote}
          isDark={isDark}
          mode="modal"
          onSave={handleEditorSave}
          onClose={closeEditor}
          onDelete={deleteNote}
          onPin={pinNote}
          onArchive={archiveNote}
          onColorChange={changeColor}
          folderTree={folderTree}
          onMove={moveNote}
          onRenameNote={renameNote}
          allNotes={notes}
          backlinkIndex={backlinkIndex}
          onOpenNote={openNote}
          notesDir={settings.notesDir}
        />
      )}

      {showSettings && (
        <SettingsPanel
          settings={settings}
          isDark={isDark}
          notes={notes}
          onSave={updateSettings}
          onClose={() => setShowSettings(false)}
        />
      )}
    </div>
  )
}

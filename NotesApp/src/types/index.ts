export type NoteColor =
  | 'default'
  | 'red'
  | 'orange'
  | 'yellow'
  | 'green'
  | 'teal'
  | 'blue'
  | 'darkblue'
  | 'purple'
  | 'pink'
  | 'brown'
  | 'gray'

export interface Note {
  id: string
  filePath: string
  folder: string        // relative path from notesDir, '' = root
  title: string
  content: string
  tags: string[]
  color: NoteColor
  pinned: boolean
  archived: boolean
  trashed: boolean
  created: string
  modified: string
}

export interface AppSettings {
  notesDir: string
  theme: 'light' | 'dark' | 'system'
  viewMode: 'grid' | 'list'
  graphOpenMode: 'notes' | 'folders'
  taskInboxId: string
}

// ── Task ─────────────────────────────────────────────────────
export interface Task {
  id: string            // `${noteId}::${lineIndex}`
  noteId: string
  noteTitle: string
  noteFolder: string
  text: string          // raw text (includes @date and !priority markers)
  displayText: string   // text with markers stripped
  checked: boolean
  dueDate?: string      // ISO date string (YYYY-MM-DD or YYYY-MM-DDTHH:MM)
  priority: 'high' | 'medium' | 'low' | 'none'
  lineIndex: number
}

// ── Folder tree ──────────────────────────────────────────────
export interface NoteRef {
  id: string
  title: string
  filePath: string
  folder: string
  color: NoteColor
  pinned: boolean
  archived: boolean
  trashed: boolean
  modified: string
  tags: string[]
}

export interface FolderNode {
  name: string
  path: string          // relative from notesDir; '' = root
  children: FolderNode[]
  notes: NoteRef[]
}

export type AppView = 'notes' | 'folders' | 'graph' | 'tasks' | 'projects'
export type ActiveView = 'notes' | 'archive' | 'trash' | 'system'

// ── Project Management ────────────────────────────────────────
export interface KanbanColumn {
  id: string
  title: string
  color?: string
}

export interface TimelineItem {
  id: string
  date: string        // ISO YYYY-MM-DD
  endDate?: string    // ISO (for type: 'phase')
  title: string
  description?: string
  type: 'milestone' | 'event' | 'phase'
  color?: string
  noteId?: string     // optional link to a note in this project
}

export interface ProjectConfig {
  title?: string
  description?: string
  color?: string
  kanban: {
    columns: KanbanColumn[]
    cards: Record<string, { column: string; order?: number; priority?: 'high' | 'medium' | 'low' | 'none' }>
  }
  timeline: TimelineItem[]
}

export interface ProjectInfo {
  folderPath: string  // relative from notesDir; '' = root
  folderName: string
  config: ProjectConfig
}

// ── Electron API ─────────────────────────────────────────────
export interface ElectronAPI {
  notes: {
    getAll: () => Promise<Note[]>
    save: (note: Partial<Note>) => Promise<Note>
    delete: (id: string) => Promise<boolean>
    move: (params: { id: string; targetFolder: string }) => Promise<Note>
    rename: (params: { id: string; newId: string }) => Promise<Note>
  }
  folders: {
    getTree: () => Promise<FolderNode>
    create: (params: { name: string; parentPath: string }) => Promise<boolean>
    rename: (params: { oldPath: string; newName: string }) => Promise<boolean>
    delete: (params: { folderPath: string; mode: 'trash' | 'permanent' }) => Promise<boolean>
  }
  settings: {
    get: () => Promise<AppSettings>
    set: (settings: Partial<AppSettings>) => Promise<AppSettings>
  }
  dialog: {
    openDirectory: () => Promise<string | null>
  }
  shell: {
    openPath: (path: string) => Promise<string>
  }
  notifications: {
    show: (opts: { title: string; body: string }) => Promise<void>
  }
  projects: {
    list: () => Promise<ProjectInfo[]>
    getConfig: (folderPath: string) => Promise<ProjectConfig>
    saveConfig: (folderPath: string, config: ProjectConfig) => Promise<void>
  }
  images: {
    save: (params: { data: string; fileName: string; folderPath: string }) => Promise<string>
  }
}

declare global {
  interface Window {
    electronAPI: ElectronAPI
  }
}

import { app, BrowserWindow, ipcMain, dialog, shell, Notification, protocol, net } from 'electron'
import * as path from 'path'
import * as fs from 'fs'
import * as os from 'os'
import Store from 'electron-store'

// eslint-disable-next-line @typescript-eslint/no-var-requires
const matter = require('gray-matter')
// eslint-disable-next-line @typescript-eslint/no-var-requires
const yaml = require('js-yaml')

interface StoreSchema {
  notesDir: string
  theme: 'light' | 'dark' | 'system'
  viewMode: 'grid' | 'list'
  graphOpenMode: 'notes' | 'folders'
  taskInboxId: string
}

const store = new Store<StoreSchema>({
  defaults: {
    notesDir: path.join(os.homedir(), 'Notizen'),
    theme: 'system',
    viewMode: 'grid',
    graphOpenMode: 'notes',
    taskInboxId: 'aufgaben',
  },
})

const isDev = process.env.NODE_ENV === 'development' || !app.isPackaged
let mainWindow: BrowserWindow | null = null

// Register custom protocol for serving local note assets (images etc.)
// Must be called before app is ready.
protocol.registerSchemesAsPrivileged([
  { scheme: 'notes-asset', privileges: { secure: true, supportFetchAPI: true, corsEnabled: false } }
])

function getNotesDir(): string {
  const dir = store.get('notesDir') as string
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true })
  return dir
}

interface NoteData {
  id: string; filePath: string; folder: string; title: string
  content: string; tags: string[]; color: string; pinned: boolean
  archived: boolean; trashed: boolean; created: string; modified: string
}

function parseNoteFile(filePath: string, notesDir: string): NoteData | null {
  try {
    const raw = fs.readFileSync(filePath, 'utf-8')
    const { data, content } = matter(raw)
    const stat = fs.statSync(filePath)
    const id = path.basename(filePath, '.md')
    const rel = path.relative(notesDir, path.dirname(filePath))
    const folder = rel === '.' || rel === '' ? '' : rel
    return {
      id, filePath, folder,
      title: data.title ?? '',
      content: content.trim(),
      tags: Array.isArray(data.tags) ? data.tags : [],
      color: data.color ?? 'default',
      pinned: data.pinned ?? false,
      archived: data.archived ?? false,
      trashed: data.trashed ?? false,
      created: data.created ? new Date(data.created).toISOString() : stat.birthtime.toISOString(),
      modified: data.modified ? new Date(data.modified).toISOString() : stat.mtime.toISOString(),
    }
  } catch { return null }
}

function scanNotesRecursive(dirPath: string, notesDir: string): NoteData[] {
  const notes: NoteData[] = []
  let entries: fs.Dirent[]
  try { entries = fs.readdirSync(dirPath, { withFileTypes: true }) } catch { return notes }
  for (const entry of entries) {
    if (entry.isFile() && entry.name.endsWith('.md')) {
      const n = parseNoteFile(path.join(dirPath, entry.name), notesDir)
      if (n) notes.push(n)
    } else if (entry.isDirectory() && !entry.name.startsWith('.') && !entry.name.startsWith('_')) {
      notes.push(...scanNotesRecursive(path.join(dirPath, entry.name), notesDir))
    }
  }
  return notes
}

interface FolderTreeNode {
  name: string; path: string
  children: FolderTreeNode[]
  notes: { id: string; title: string; filePath: string; folder: string; color: string; pinned: boolean; modified: string; tags: string[]; archived: boolean; trashed: boolean }[]
}

function buildFolderTree(dirPath: string, notesDir: string): FolderTreeNode {
  const rel = path.relative(notesDir, dirPath)
  const name = rel === '' ? 'Notizen' : path.basename(dirPath)
  const folderPath = rel === '' ? '' : rel
  let entries: fs.Dirent[] = []
  try { entries = fs.readdirSync(dirPath, { withFileTypes: true }) } catch {}

  const children: FolderTreeNode[] = entries
    .filter(e => e.isDirectory() && !e.name.startsWith('.') && !e.name.startsWith('_'))
    .map(e => buildFolderTree(path.join(dirPath, e.name), notesDir))
    .sort((a, b) => a.name.localeCompare(b.name))

  const notes = entries
    .filter(e => e.isFile() && e.name.endsWith('.md'))
    .map(e => {
      const fp = path.join(dirPath, e.name)
      try {
        const raw = fs.readFileSync(fp, 'utf-8')
        const { data } = matter(raw)
        const stat = fs.statSync(fp)
        return {
          id: e.name.replace('.md', ''),
          title: (data.title as string) || e.name.replace('.md', 'Untitled'),
          filePath: fp, folder: folderPath,
          color: (data.color as string) ?? 'default',
          pinned: (data.pinned as boolean) ?? false,
          tags: Array.isArray(data.tags) ? (data.tags as string[]) : [],
          modified: data.modified ? new Date(data.modified as string).toISOString() : stat.mtime.toISOString(),
          archived: (data.archived as boolean) ?? false,
          trashed: (data.trashed as boolean) ?? false,
        }
      } catch { return null }
    })
    .filter((n): n is NonNullable<typeof n> => n !== null)
    .sort((a, b) => a.title.localeCompare(b.title))

  return { name, path: folderPath, children, notes }
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280, height: 840, minWidth: 800, minHeight: 600,
    title: 'Horizon Nodes',
    icon: path.join(__dirname, '../dist/Logo.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false },
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    backgroundColor: '#fafafa', show: false,
  })
  if (isDev) { mainWindow.loadURL('http://localhost:5173') }
  else { mainWindow.loadFile(path.join(__dirname, '../dist/index.html')) }
  mainWindow.once('ready-to-show', () => mainWindow?.show())
  mainWindow.on('closed', () => { mainWindow = null })
}

// Notes IPC
ipcMain.handle('notes:getAll', async () => {
  const notesDir = getNotesDir()
  return scanNotesRecursive(notesDir, notesDir)
})

ipcMain.handle('notes:save', async (_e, note: Record<string, unknown>) => {
  const notesDir = getNotesDir()
  const folder = (note.folder as string) ?? ''
  const folderAbs = path.join(notesDir, folder)
  if (!fs.existsSync(folderAbs)) fs.mkdirSync(folderAbs, { recursive: true })
  const id = (note.id as string) || String(Date.now())
  const filePath = path.join(folderAbs, `${id}.md`)
  const now = new Date().toISOString()
  const frontmatter = {
    title: note.title ?? '', tags: note.tags ?? [], color: note.color ?? 'default',
    pinned: note.pinned ?? false, archived: note.archived ?? false, trashed: note.trashed ?? false,
    created: note.created ?? now, modified: now,
  }
  fs.writeFileSync(filePath, matter.stringify((note.content as string) ?? '', frontmatter), 'utf-8')
  return { ...note, id, filePath, folder, modified: now }
})

ipcMain.handle('notes:delete', async (_e, id: string) => {
  const notesDir = getNotesDir()
  const note = scanNotesRecursive(notesDir, notesDir).find(n => n.id === id)
  if (note && fs.existsSync(note.filePath)) fs.unlinkSync(note.filePath)
  return true
})

ipcMain.handle('notes:move', async (_e, params: { id: string; targetFolder: string }) => {
  const notesDir = getNotesDir()
  const note = scanNotesRecursive(notesDir, notesDir).find(n => n.id === params.id)
  if (!note) throw new Error(`Note ${params.id} not found`)
  const targetAbs = path.join(notesDir, params.targetFolder)
  if (!fs.existsSync(targetAbs)) fs.mkdirSync(targetAbs, { recursive: true })
  const newFilePath = path.join(targetAbs, `${note.id}.md`)
  if (note.filePath !== newFilePath) fs.renameSync(note.filePath, newFilePath)
  return { ...note, filePath: newFilePath, folder: params.targetFolder }
})

ipcMain.handle('notes:rename', async (_e, params: { id: string; newId: string }) => {
  const notesDir = getNotesDir()
  const note = scanNotesRecursive(notesDir, notesDir).find(n => n.id === params.id)
  if (!note) throw new Error(`Note ${params.id} not found`)
  const sanitized = params.newId.replace(/[/\\:*?"<>|]/g, '-').trim()
  if (!sanitized) throw new Error('Ungültiger Dateiname')
  const newFilePath = path.join(path.dirname(note.filePath), `${sanitized}.md`)
  if (fs.existsSync(newFilePath) && newFilePath !== note.filePath) throw new Error(`Datei '${sanitized}.md' existiert bereits`)
  if (newFilePath !== note.filePath) fs.renameSync(note.filePath, newFilePath)
  return { ...note, id: sanitized, filePath: newFilePath }
})

// Folders IPC
ipcMain.handle('folders:getTree', async () => {
  const notesDir = getNotesDir()
  return buildFolderTree(notesDir, notesDir)
})

ipcMain.handle('folders:create', async (_e, params: { name: string; parentPath: string }) => {
  const notesDir = getNotesDir()
  fs.mkdirSync(path.join(notesDir, params.parentPath, params.name), { recursive: true })
  return true
})

ipcMain.handle('folders:rename', async (_e, params: { oldPath: string; newName: string }) => {
  const notesDir = getNotesDir()
  const oldAbs = path.join(notesDir, params.oldPath)
  const newAbs = path.join(path.dirname(oldAbs), params.newName)
  if (!fs.existsSync(oldAbs)) throw new Error('Ordner nicht gefunden')
  if (fs.existsSync(newAbs)) throw new Error('Name bereits vorhanden')
  fs.renameSync(oldAbs, newAbs)
  return true
})

ipcMain.handle('folders:delete', async (_e, params: { folderPath: string; mode: 'trash' | 'permanent' }) => {
  const notesDir = getNotesDir()
  const absPath = path.join(notesDir, params.folderPath)
  if (!fs.existsSync(absPath)) return true
  if (params.mode === 'permanent') {
    fs.rmSync(absPath, { recursive: true, force: true })
  } else {
    const notes = scanNotesRecursive(absPath, notesDir)
    for (const note of notes) {
      const raw = fs.readFileSync(note.filePath, 'utf-8')
      const { data, content } = matter(raw)
      data.trashed = true; data.modified = new Date().toISOString()
      fs.writeFileSync(note.filePath, matter.stringify(content, data), 'utf-8')
    }
  }
  return true
})

// Settings IPC
ipcMain.handle('settings:get', () => ({
  notesDir: store.get('notesDir'), theme: store.get('theme'), viewMode: store.get('viewMode'),
  graphOpenMode: store.get('graphOpenMode'), taskInboxId: store.get('taskInboxId'),
}))

ipcMain.handle('settings:set', (_e, settings: Partial<StoreSchema>) => {
  for (const [k, v] of Object.entries(settings)) store.set(k, v)
  if (settings.notesDir && !fs.existsSync(settings.notesDir)) fs.mkdirSync(settings.notesDir, { recursive: true })
  return { notesDir: store.get('notesDir'), theme: store.get('theme'), viewMode: store.get('viewMode'),
    graphOpenMode: store.get('graphOpenMode'), taskInboxId: store.get('taskInboxId') }
})

ipcMain.handle('notifications:show', (_e, opts: { title: string; body: string }) => {
  if (Notification.isSupported()) {
    new Notification({ title: opts.title, body: opts.body }).show()
  }
})

ipcMain.handle('dialog:openDirectory', async () => {
  if (!mainWindow) return null
  const result = await dialog.showOpenDialog(mainWindow, { properties: ['openDirectory'], title: 'Notizen-Ordner auswählen' })
  return result.canceled ? null : result.filePaths[0] ?? null
})

ipcMain.handle('shell:openPath', async (_e, fp: string) => {
  // Resolve relative paths to absolute (relative to notesDir)
  const resolved = path.isAbsolute(fp) ? fp : path.join(getNotesDir(), fp)
  return shell.openPath(resolved)
})

ipcMain.handle('images:save', async (_e, params: { data: string; fileName: string; folderPath: string }) => {
  const notesDir = getNotesDir()
  const assetsDir = path.join(notesDir, params.folderPath || '', 'assets')
  fs.mkdirSync(assetsDir, { recursive: true })
  const base64 = params.data.replace(/^data:image\/[\w+]+;base64,/, '')
  const buffer = Buffer.from(base64, 'base64')
  fs.writeFileSync(path.join(assetsDir, params.fileName), buffer)
  return `assets/${params.fileName}`
})

// ── Projects IPC ─────────────────────────────────────────────
function defaultProjectConfig() {
  return {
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
}

ipcMain.handle('projects:list', async () => {
  const notesDir = getNotesDir()
  const results: unknown[] = []
  const scan = (dir: string, relPath: string) => {
    const configPath = path.join(dir, '.project.yml')
    if (fs.existsSync(configPath)) {
      try {
        const raw = fs.readFileSync(configPath, 'utf-8')
        const config = yaml.load(raw) ?? defaultProjectConfig()
        const folderName = relPath ? path.basename(dir) : path.basename(notesDir)
        results.push({ folderPath: relPath, folderName, config })
      } catch { /* skip malformed config */ }
    }
    let entries: fs.Dirent[] = []
    try { entries = fs.readdirSync(dir, { withFileTypes: true }) } catch {}
    for (const e of entries) {
      if (e.isDirectory() && !e.name.startsWith('.') && !e.name.startsWith('_')) {
        scan(path.join(dir, e.name), relPath ? `${relPath}/${e.name}` : e.name)
      }
    }
  }
  scan(notesDir, '')
  return results
})

ipcMain.handle('projects:getConfig', async (_e, folderPath: string) => {
  const configPath = path.join(getNotesDir(), folderPath, '.project.yml')
  if (!fs.existsSync(configPath)) return defaultProjectConfig()
  try {
    return yaml.load(fs.readFileSync(configPath, 'utf-8')) ?? defaultProjectConfig()
  } catch { return defaultProjectConfig() }
})

ipcMain.handle('projects:saveConfig', async (_e, folderPath: string, config: unknown) => {
  const dir = path.join(getNotesDir(), folderPath)
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(path.join(dir, '.project.yml'), yaml.dump(config), 'utf-8')
})

app.whenReady().then(() => {
  // Serve local note assets via notes-asset://abs/path/to/file
  protocol.handle('notes-asset', (request) => {
    const url = new URL(request.url)
    const filePath = decodeURIComponent(url.pathname)
    return net.fetch(`file://${filePath}`)
  })
  createWindow()
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow() })
})
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit() })

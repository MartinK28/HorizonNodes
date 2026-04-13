import { Filesystem, Directory, Encoding } from '@capacitor/filesystem'
import { Preferences } from '@capacitor/preferences'
import { LocalNotifications } from '@capacitor/local-notifications'
import matter from 'gray-matter'
import yaml from 'js-yaml'
import type { AppAPI } from './types'
import type { Note, AppSettings, FolderNode, NoteColor, ProjectInfo, ProjectConfig, KanbanColumn } from '../types'

// Notes are stored in Documents/HorizonNodes/ on Android
const NOTES_DIR = 'HorizonNodes'

// ── Helpers ──────────────────────────────────────────────────

async function ensureDir(path: string) {
  try {
    await Filesystem.mkdir({ path, directory: Directory.Documents, recursive: true })
  } catch {
    // already exists
  }
}

async function listDir(path: string): Promise<string[]> {
  try {
    const result = await Filesystem.readdir({ path, directory: Directory.Documents })
    return result.files.map(f => (typeof f === 'string' ? f : f.name))
  } catch {
    return []
  }
}

async function readFile(path: string): Promise<string> {
  const result = await Filesystem.readFile({ path, directory: Directory.Documents, encoding: Encoding.UTF8 })
  return result.data as string
}

async function writeFile(path: string, data: string) {
  await Filesystem.writeFile({ path, directory: Directory.Documents, data, encoding: Encoding.UTF8, recursive: true })
}

async function deleteFile(path: string) {
  try {
    await Filesystem.deleteFile({ path, directory: Directory.Documents })
  } catch { /* ignore */ }
}

async function moveFile(from: string, to: string) {
  const data = await readFile(from)
  await writeFile(to, data)
  await deleteFile(from)
}

// Parse a .md file into a Note object
function parseNote(rawContent: string, id: string, folder: string): Note {
  const parsed = matter(rawContent)
  const data = parsed.data as Record<string, unknown>
  return {
    id,
    filePath: folder ? `${NOTES_DIR}/${folder}/${id}.md` : `${NOTES_DIR}/${id}.md`,
    folder,
    title: (data.title as string) ?? id,
    content: parsed.content.trim(),
    tags: Array.isArray(data.tags) ? (data.tags as string[]) : [],
    color: (data.color as NoteColor) ?? 'default',
    pinned: Boolean(data.pinned),
    archived: Boolean(data.archived),
    trashed: Boolean(data.trashed),
    created: (data.created as string) ?? new Date().toISOString(),
    modified: (data.modified as string) ?? new Date().toISOString(),
  }
}

// Serialise a Note back to YAML+markdown
function stringifyNote(note: Partial<Note>): string {
  const frontmatter = {
    title: note.title ?? '',
    tags: note.tags ?? [],
    color: note.color ?? 'default',
    pinned: note.pinned ?? false,
    archived: note.archived ?? false,
    trashed: note.trashed ?? false,
    created: note.created ?? new Date().toISOString(),
    modified: new Date().toISOString(),
  }
  return matter.stringify((note.content as string) ?? '', frontmatter)
}

// Recursively scan a folder for .md files and return Notes
async function scanNotesRecursive(dirRelPath: string, folderRelPath: string): Promise<Note[]> {
  const entries = await listDir(dirRelPath)
  const notes: Note[] = []
  for (const entry of entries) {
    if (entry.startsWith('.') || entry.startsWith('_')) continue
    if (entry.endsWith('.md')) {
      const id = entry.replace(/\.md$/, '')
      try {
        const raw = await readFile(`${dirRelPath}/${entry}`)
        notes.push(parseNote(raw, id, folderRelPath))
      } catch { /* skip unreadable files */ }
    } else {
      // Check if it's a directory by trying to list it
      const subPath = `${dirRelPath}/${entry}`
      const subEntries = await listDir(subPath)
      if (subEntries !== null) {
        const subFolder = folderRelPath ? `${folderRelPath}/${entry}` : entry
        const subNotes = await scanNotesRecursive(subPath, subFolder)
        notes.push(...subNotes)
      }
    }
  }
  return notes
}

// Build a FolderNode tree recursively
async function buildFolderTree(dirRelPath: string, name: string, relPath: string): Promise<FolderNode> {
  const entries = await listDir(dirRelPath)
  const children: FolderNode[] = []
  for (const entry of entries) {
    if (entry.startsWith('.') || entry.startsWith('_')) continue
    const subPath = `${dirRelPath}/${entry}`
    const subEntries = await listDir(subPath)
    if (subEntries.length >= 0) {
      const childRelPath = relPath ? `${relPath}/${entry}` : entry
      children.push(await buildFolderTree(subPath, entry, childRelPath))
    }
  }
  return { name, path: relPath, children }
}

// Default app settings for Android
const DEFAULT_SETTINGS: AppSettings = {
  notesDir: `Documents/${NOTES_DIR}`,
  theme: 'system',
  viewMode: 'grid',
  graphOpenMode: 'notes',
  taskInboxId: '',
}

function defaultProjectConfig(): ProjectConfig {
  return {
    kanban: {
      columns: [
        { id: 'backlog', title: 'Backlog' },
        { id: 'todo', title: 'Todo' },
        { id: 'doing', title: 'In Bearbeitung' },
        { id: 'review', title: 'Review' },
        { id: 'done', title: 'Erledigt' },
      ] as KanbanColumn[],
      cards: {},
    },
    timeline: [],
  }
}

// ── API Implementation ────────────────────────────────────────

export const capacitorAPI: AppAPI = {
  notes: {
    async getAll() {
      await ensureDir(NOTES_DIR)
      return scanNotesRecursive(NOTES_DIR, '')
    },

    async save(note) {
      await ensureDir(NOTES_DIR)
      const id = note.id || String(Date.now())
      const folder = note.folder ?? ''
      const dirPath = folder ? `${NOTES_DIR}/${folder}` : NOTES_DIR
      await ensureDir(dirPath)
      const filePath = `${dirPath}/${id}.md`
      const now = new Date().toISOString()
      const toSave: Partial<Note> = { ...note, id, folder, created: note.created ?? now }
      await writeFile(filePath, stringifyNote(toSave))
      return {
        ...toSave,
        id,
        folder,
        filePath,
        title: note.title ?? id,
        content: note.content ?? '',
        tags: note.tags ?? [],
        color: note.color ?? 'default',
        pinned: note.pinned ?? false,
        archived: note.archived ?? false,
        trashed: note.trashed ?? false,
        created: toSave.created!,
        modified: now,
      } as Note
    },

    async delete(id) {
      // Find and move to _trash
      const all = await capacitorAPI.notes.getAll()
      const note = all.find(n => n.id === id)
      if (!note) return false
      const folder = note.folder ? `${NOTES_DIR}/${note.folder}` : NOTES_DIR
      const src = `${folder}/${id}.md`
      await ensureDir(`${NOTES_DIR}/_trash`)
      await moveFile(src, `${NOTES_DIR}/_trash/${id}.md`)
      return true
    },

    async move({ id, targetFolder }) {
      const all = await capacitorAPI.notes.getAll()
      const note = all.find(n => n.id === id)
      if (!note) throw new Error('Note not found')
      const srcDir = note.folder ? `${NOTES_DIR}/${note.folder}` : NOTES_DIR
      const dstDir = targetFolder ? `${NOTES_DIR}/${targetFolder}` : NOTES_DIR
      await ensureDir(dstDir)
      const raw = await readFile(`${srcDir}/${id}.md`)
      await writeFile(`${dstDir}/${id}.md`, raw)
      await deleteFile(`${srcDir}/${id}.md`)
      return { ...note, folder: targetFolder, filePath: `${dstDir}/${id}.md` }
    },

    async rename({ id, newId }) {
      const all = await capacitorAPI.notes.getAll()
      const note = all.find(n => n.id === id)
      if (!note) throw new Error('Note not found')
      const dir = note.folder ? `${NOTES_DIR}/${note.folder}` : NOTES_DIR
      await moveFile(`${dir}/${id}.md`, `${dir}/${newId}.md`)
      return { ...note, id: newId, filePath: `${dir}/${newId}.md` }
    },
  },

  folders: {
    async getTree() {
      await ensureDir(NOTES_DIR)
      return buildFolderTree(NOTES_DIR, 'Notizen', '')
    },

    async create({ name, parentPath }) {
      const dirPath = parentPath ? `${NOTES_DIR}/${parentPath}/${name}` : `${NOTES_DIR}/${name}`
      await ensureDir(dirPath)
      return true
    },

    async rename({ oldPath, newName }) {
      const parts = oldPath.split('/')
      parts[parts.length - 1] = newName
      const newPath = parts.join('/')
      // Copy all files recursively (Capacitor has no rename-dir)
      const copyDir = async (src: string, dst: string) => {
        await ensureDir(dst)
        const entries = await listDir(src)
        for (const e of entries) {
          const srcP = `${src}/${e}`
          const dstP = `${dst}/${e}`
          if (e.endsWith('.md') || e.endsWith('.yml')) {
            const data = await readFile(srcP)
            await writeFile(dstP, data)
            await deleteFile(srcP)
          } else {
            await copyDir(srcP, dstP)
          }
        }
        try { await Filesystem.rmdir({ path: src, directory: Directory.Documents }) } catch { /* ok */ }
      }
      await copyDir(`${NOTES_DIR}/${oldPath}`, `${NOTES_DIR}/${newPath}`)
      return true
    },

    async delete({ folderPath }) {
      // Move contents to _trash
      const entries = await listDir(`${NOTES_DIR}/${folderPath}`)
      await ensureDir(`${NOTES_DIR}/_trash`)
      for (const e of entries) {
        if (e.endsWith('.md')) {
          await moveFile(`${NOTES_DIR}/${folderPath}/${e}`, `${NOTES_DIR}/_trash/${e}`)
        }
      }
      try { await Filesystem.rmdir({ path: `${NOTES_DIR}/${folderPath}`, directory: Directory.Documents }) } catch { /* ok */ }
      return true
    },
  },

  settings: {
    async get() {
      const { value } = await Preferences.get({ key: 'app_settings' })
      if (!value) return DEFAULT_SETTINGS
      try {
        return { ...DEFAULT_SETTINGS, ...JSON.parse(value) }
      } catch {
        return DEFAULT_SETTINGS
      }
    },

    async set(partial) {
      const current = await capacitorAPI.settings.get()
      const merged = { ...current, ...partial }
      await Preferences.set({ key: 'app_settings', value: JSON.stringify(merged) })
      return merged
    },
  },

  dialog: {
    async openDirectory() {
      // No folder picker on Android — directory is fixed
      return null
    },
  },

  shell: {
    async openPath() {
      // No-op on Android
      return ''
    },
  },

  notifications: {
    async show({ title, body }) {
      try {
        await LocalNotifications.requestPermissions()
        await LocalNotifications.schedule({
          notifications: [{
            title,
            body,
            id: Math.floor(Math.random() * 100000),
            schedule: { at: new Date(Date.now() + 100) },
          }],
        })
      } catch { /* ignore notification errors */ }
    },
  },

  projects: {
    async list() {
      await ensureDir(NOTES_DIR)
      const results: ProjectInfo[] = []
      const scan = async (dir: string, relPath: string) => {
        const entries = await listDir(dir)
        if (entries.includes('.project.yml')) {
          try {
            const raw = await readFile(`${dir}/.project.yml`)
            const config = (yaml.load(raw) as ProjectConfig) ?? defaultProjectConfig()
            const folderName = relPath ? relPath.split('/').pop()! : 'Root'
            results.push({ folderPath: relPath, folderName, config })
          } catch { /* skip */ }
        }
        for (const e of entries) {
          if (e.startsWith('.') || e.startsWith('_') || e.endsWith('.md') || e.endsWith('.yml')) continue
          await scan(`${dir}/${e}`, relPath ? `${relPath}/${e}` : e)
        }
      }
      await scan(NOTES_DIR, '')
      return results
    },

    async getConfig(folderPath) {
      const configPath = folderPath
        ? `${NOTES_DIR}/${folderPath}/.project.yml`
        : `${NOTES_DIR}/.project.yml`
      try {
        const raw = await readFile(configPath)
        return (yaml.load(raw) as ProjectConfig) ?? defaultProjectConfig()
      } catch {
        return defaultProjectConfig()
      }
    },

    async saveConfig(folderPath, config) {
      const dirPath = folderPath ? `${NOTES_DIR}/${folderPath}` : NOTES_DIR
      await ensureDir(dirPath)
      await writeFile(`${dirPath}/.project.yml`, yaml.dump(config))
    },
  },

  images: {
    async save({ data, fileName, folderPath }) {
      const dirPath = folderPath
        ? `${NOTES_DIR}/${folderPath}/assets`
        : `${NOTES_DIR}/assets`
      await ensureDir(dirPath)
      // data is a base64 data URL like "data:image/png;base64,..."
      const base64 = data.replace(/^data:[^;]+;base64,/, '')
      await Filesystem.writeFile({
        path: `${dirPath}/${fileName}`,
        directory: Directory.Documents,
        data: base64,
      })
      // Return relative path
      return `assets/${fileName}`
    },
  },
}

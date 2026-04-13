import type { Note, AppSettings, FolderNode, ProjectInfo, ProjectConfig } from '../types'

export interface AppAPI {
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

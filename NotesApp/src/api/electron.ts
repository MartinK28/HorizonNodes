import type { AppAPI } from './types'

export const electronAPI: AppAPI = {
  notes: {
    getAll: () => window.electronAPI.notes.getAll(),
    save: (note) => window.electronAPI.notes.save(note),
    delete: (id) => window.electronAPI.notes.delete(id),
    move: (params) => window.electronAPI.notes.move(params),
    rename: (params) => window.electronAPI.notes.rename(params),
  },
  folders: {
    getTree: () => window.electronAPI.folders.getTree(),
    create: (params) => window.electronAPI.folders.create(params),
    rename: (params) => window.electronAPI.folders.rename(params),
    delete: (params) => window.electronAPI.folders.delete(params),
  },
  settings: {
    get: () => window.electronAPI.settings.get(),
    set: (s) => window.electronAPI.settings.set(s),
  },
  dialog: {
    openDirectory: () => window.electronAPI.dialog.openDirectory(),
  },
  shell: {
    openPath: (p) => window.electronAPI.shell.openPath(p),
  },
  notifications: {
    show: (opts) => window.electronAPI.notifications.show(opts),
  },
  projects: {
    list: () => window.electronAPI.projects.list(),
    getConfig: (fp) => window.electronAPI.projects.getConfig(fp),
    saveConfig: (fp, cfg) => window.electronAPI.projects.saveConfig(fp, cfg),
  },
  images: {
    save: (params) => window.electronAPI.images.save(params),
  },
}

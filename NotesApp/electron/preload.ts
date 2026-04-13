import { contextBridge, ipcRenderer } from 'electron'

contextBridge.exposeInMainWorld('electronAPI', {
  notes: {
    getAll: () => ipcRenderer.invoke('notes:getAll'),
    save: (note: unknown) => ipcRenderer.invoke('notes:save', note),
    delete: (id: string) => ipcRenderer.invoke('notes:delete', id),
    move: (params: unknown) => ipcRenderer.invoke('notes:move', params),
    rename: (params: unknown) => ipcRenderer.invoke('notes:rename', params),
  },
  folders: {
    getTree: () => ipcRenderer.invoke('folders:getTree'),
    create: (params: unknown) => ipcRenderer.invoke('folders:create', params),
    rename: (params: unknown) => ipcRenderer.invoke('folders:rename', params),
    delete: (params: unknown) => ipcRenderer.invoke('folders:delete', params),
  },
  settings: {
    get: () => ipcRenderer.invoke('settings:get'),
    set: (settings: unknown) => ipcRenderer.invoke('settings:set', settings),
  },
  dialog: {
    openDirectory: () => ipcRenderer.invoke('dialog:openDirectory'),
  },
  shell: {
    openPath: (path: string) => ipcRenderer.invoke('shell:openPath', path),
  },
  notifications: {
    show: (opts: unknown) => ipcRenderer.invoke('notifications:show', opts),
  },
  projects: {
    list: () => ipcRenderer.invoke('projects:list'),
    getConfig: (folderPath: string) => ipcRenderer.invoke('projects:getConfig', folderPath),
    saveConfig: (folderPath: string, config: unknown) => ipcRenderer.invoke('projects:saveConfig', folderPath, config),
  },
  images: {
    save: (params: unknown) => ipcRenderer.invoke('images:save', params),
  },
})

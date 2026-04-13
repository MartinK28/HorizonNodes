"use strict";

// electron/preload.ts
var import_electron = require("electron");
import_electron.contextBridge.exposeInMainWorld("electronAPI", {
  notes: {
    getAll: () => import_electron.ipcRenderer.invoke("notes:getAll"),
    save: (note) => import_electron.ipcRenderer.invoke("notes:save", note),
    delete: (id) => import_electron.ipcRenderer.invoke("notes:delete", id),
    move: (params) => import_electron.ipcRenderer.invoke("notes:move", params),
    rename: (params) => import_electron.ipcRenderer.invoke("notes:rename", params)
  },
  folders: {
    getTree: () => import_electron.ipcRenderer.invoke("folders:getTree"),
    create: (params) => import_electron.ipcRenderer.invoke("folders:create", params),
    rename: (params) => import_electron.ipcRenderer.invoke("folders:rename", params),
    delete: (params) => import_electron.ipcRenderer.invoke("folders:delete", params)
  },
  settings: {
    get: () => import_electron.ipcRenderer.invoke("settings:get"),
    set: (settings) => import_electron.ipcRenderer.invoke("settings:set", settings)
  },
  dialog: {
    openDirectory: () => import_electron.ipcRenderer.invoke("dialog:openDirectory")
  },
  shell: {
    openPath: (path) => import_electron.ipcRenderer.invoke("shell:openPath", path)
  },
  notifications: {
    show: (opts) => import_electron.ipcRenderer.invoke("notifications:show", opts)
  },
  projects: {
    list: () => import_electron.ipcRenderer.invoke("projects:list"),
    getConfig: (folderPath) => import_electron.ipcRenderer.invoke("projects:getConfig", folderPath),
    saveConfig: (folderPath, config) => import_electron.ipcRenderer.invoke("projects:saveConfig", folderPath, config)
  },
  images: {
    save: (params) => import_electron.ipcRenderer.invoke("images:save", params)
  }
});

import { useState } from 'react'
import { Capacitor } from '@capacitor/core'
import { X, FolderOpen, Sun, Moon, Monitor, ExternalLink, LayoutGrid, FolderTree } from 'lucide-react'
import { AppSettings, Note } from '../types'
import { api } from '../api'

interface SettingsPanelProps {
  settings: AppSettings
  isDark: boolean
  notes?: Note[]
  onSave: (settings: Partial<AppSettings>) => Promise<void>
  onClose: () => void
}

export default function SettingsPanel({
  settings,
  notes,
  onSave,
  onClose,
}: SettingsPanelProps) {
  const [notesDir, setNotesDir] = useState(settings.notesDir)
  const [theme, setTheme] = useState(settings.theme)
  const [graphOpenMode, setGraphOpenMode] = useState<AppSettings['graphOpenMode']>(settings.graphOpenMode ?? 'notes')
  const [taskInboxId, setTaskInboxId] = useState(settings.taskInboxId ?? 'aufgaben')

  const inboxCandidates = (notes ?? [])
    .filter(n => !n.trashed && !n.archived)
    .sort((a, b) => (a.title || a.id).localeCompare(b.title || b.id))

  const handleSelectDirectory = async () => {
    const dir = await api.dialog.openDirectory()
    if (dir) setNotesDir(dir)
  }

  const handleSave = async () => {
    await onSave({ notesDir, theme, graphOpenMode, taskInboxId })
    onClose()
  }

  const handleOpenDir = () => {
    if (notesDir) api.shell.openPath(notesDir)
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 dark:bg-black/60 backdrop-blur-sm animate-fade-in"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="relative w-full max-w-md bg-white dark:bg-gray-900 rounded-2xl shadow-2xl border border-gray-200 dark:border-gray-700 animate-slide-up overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 dark:border-gray-800">
          <h2 className="text-base font-semibold text-gray-900 dark:text-gray-100">
            Einstellungen
          </h2>
          <button className="toolbar-btn !p-1.5" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        {/* Content */}
        <div className="px-6 py-5 space-y-6">
          {/* Notes directory */}
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
              Notizen-Ordner
            </label>
            <div className="flex gap-2">
              <div className="flex-1 flex items-center gap-2 px-3 py-2 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg">
                <span className="text-xs text-gray-600 dark:text-gray-400 truncate flex-1 font-mono">
                  {notesDir || 'Kein Ordner gewählt'}
                </span>
                <button
                  onClick={handleOpenDir}
                  className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 flex-shrink-0"
                  title="Im Dateimanager öffnen"
                >
                  <ExternalLink size={14} />
                </button>
              </div>
              {!Capacitor.isNativePlatform() && (
                <button
                  onClick={handleSelectDirectory}
                  className="flex items-center gap-1.5 px-3 py-2 bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300 rounded-lg text-sm font-medium transition-colors"
                >
                  <FolderOpen size={15} />
                  Ändern
                </button>
              )}
            </div>
            <p className="text-xs text-gray-400 dark:text-gray-500 mt-1.5">
              Notizen werden als .md Dateien in diesem Ordner gespeichert.
            </p>
          </div>

          {/* Theme */}
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
              Design
            </label>
            <div className="grid grid-cols-3 gap-2">
              {[
                { value: 'light' as const, label: 'Hell', Icon: Sun },
                { value: 'dark' as const, label: 'Dunkel', Icon: Moon },
                { value: 'system' as const, label: 'System', Icon: Monitor },
              ].map(({ value, label, Icon }) => (
                <button
                  key={value}
                  onClick={() => setTheme(value)}
                  className={`flex flex-col items-center gap-1.5 p-3 rounded-xl border-2 transition-all ${
                    theme === value
                      ? 'border-yellow-400 bg-yellow-50 dark:bg-yellow-900/20 text-yellow-700 dark:text-yellow-300'
                      : 'border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-400 hover:border-gray-300 dark:hover:border-gray-600'
                  }`}
                >
                  <Icon size={18} />
                  <span className="text-xs font-medium">{label}</span>
                </button>
              ))}
            </div>
          </div>
          {/* Graph open mode */}
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
              Graph: Notiz öffnen in
            </label>
            <div className="grid grid-cols-2 gap-2">
              {[
                { value: 'notes' as const, label: 'Karten-Ansicht', Icon: LayoutGrid },
                { value: 'folders' as const, label: 'Ordner-Ansicht', Icon: FolderTree },
              ].map(({ value, label, Icon }) => (
                <button
                  key={value}
                  onClick={() => setGraphOpenMode(value)}
                  className={`flex flex-col items-center gap-1.5 p-3 rounded-xl border-2 transition-all ${
                    graphOpenMode === value
                      ? 'border-yellow-400 bg-yellow-50 dark:bg-yellow-900/20 text-yellow-700 dark:text-yellow-300'
                      : 'border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-400 hover:border-gray-300 dark:hover:border-gray-600'
                  }`}
                >
                  <Icon size={18} />
                  <span className="text-xs font-medium">{label}</span>
                </button>
              ))}
            </div>
            <p className="text-xs text-gray-400 dark:text-gray-500 mt-1.5">
              In welche Ansicht gewechselt wird, wenn eine Notiz im Graph geöffnet wird.
            </p>
          </div>

          {/* Task inbox */}
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
              Aufgaben-Posteingang
            </label>
            <select
              value={taskInboxId}
              onChange={e => setTaskInboxId(e.target.value)}
              className="w-full px-3 py-2 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg text-sm text-gray-700 dark:text-gray-300 outline-none"
            >
              {inboxCandidates.length === 0 && (
                <option value="aufgaben">aufgaben (wird erstellt)</option>
              )}
              {inboxCandidates.map(n => (
                <option key={n.id} value={n.id}>{n.title || n.id}</option>
              ))}
            </select>
            <p className="text-xs text-gray-400 dark:text-gray-500 mt-1.5">
              Neue Aufgaben aus dem Schnellerfassungsfeld werden in diese Notiz gespeichert.
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="flex justify-end gap-2 px-6 py-4 border-t border-gray-100 dark:border-gray-800">
          <button
            onClick={onClose}
            className="px-4 py-2 text-sm text-gray-600 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
          >
            Abbrechen
          </button>
          <button
            onClick={handleSave}
            className="px-4 py-2 text-sm font-medium bg-yellow-400 hover:bg-yellow-500 text-gray-900 rounded-lg transition-colors"
          >
            Speichern
          </button>
        </div>
      </div>
    </div>
  )
}

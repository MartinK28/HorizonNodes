import { Menu, Search, SunMedium, Moon, Settings, X, LayoutGrid, FolderTree, GitGraph, ListTodo, Kanban } from 'lucide-react'
import { AppView } from '../types'
import logoUrl from '../assets/Logo.png'

interface HeaderProps {
  searchQuery: string
  onSearchChange: (q: string) => void
  onToggleSidebar: () => void
  onToggleTheme: () => void
  onOpenSettings: () => void
  isDark: boolean
  appView: AppView
  onAppViewChange: (v: AppView) => void
  showSearch?: boolean
}

export default function Header({
  searchQuery,
  onSearchChange,
  onToggleSidebar,
  onToggleTheme,
  onOpenSettings,
  isDark,
  appView,
  onAppViewChange,
  showSearch = true,
}: HeaderProps) {
  return (
    <header className="flex items-center gap-2 px-3 py-2 border-b border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-950 z-10 flex-shrink-0">
      <button onClick={onToggleSidebar} className="toolbar-btn" title="Seitenleiste">
        <Menu size={20} />
      </button>

      <div className="flex items-center gap-2 mr-1">
        <img src={logoUrl} alt="Horizon Nodes" className="w-7 h-7 object-contain flex-shrink-0" />
        <span className="text-base font-bold text-gray-800 dark:text-gray-100 hidden sm:block tracking-tight">
          Horizon Nodes
        </span>
      </div>

      {/* View mode tabs */}
      <div className="flex items-center bg-gray-100 dark:bg-gray-800 rounded-lg p-0.5 mr-1">
        <button
          onClick={() => onAppViewChange('notes')}
          className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-sm font-medium transition-all
            ${appView === 'notes'
              ? 'bg-white dark:bg-gray-700 text-gray-800 dark:text-gray-100 shadow-sm'
              : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300'
            }`}
          title="Karten-Ansicht"
        >
          <LayoutGrid size={14} />
          <span className="hidden md:block">Karten</span>
        </button>
        <button
          onClick={() => onAppViewChange('folders')}
          className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-sm font-medium transition-all
            ${appView === 'folders'
              ? 'bg-white dark:bg-gray-700 text-gray-800 dark:text-gray-100 shadow-sm'
              : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300'
            }`}
          title="Ordner-Ansicht"
        >
          <FolderTree size={14} />
          <span className="hidden md:block">Ordner</span>
        </button>
        <button
          onClick={() => onAppViewChange('graph')}
          className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-sm font-medium transition-all
            ${appView === 'graph'
              ? 'bg-white dark:bg-gray-700 text-gray-800 dark:text-gray-100 shadow-sm'
              : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300'
            }`}
          title="Graph-Ansicht"
        >
          <GitGraph size={14} />
          <span className="hidden md:block">Graph</span>
        </button>
        <button
          onClick={() => onAppViewChange('tasks')}
          className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-sm font-medium transition-all
            ${appView === 'tasks'
              ? 'bg-white dark:bg-gray-700 text-gray-800 dark:text-gray-100 shadow-sm'
              : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300'
            }`}
          title="Aufgaben"
        >
          <ListTodo size={14} />
          <span className="hidden md:block">Aufgaben</span>
        </button>
        <button
          onClick={() => onAppViewChange('projects')}
          className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-sm font-medium transition-all
            ${appView === 'projects'
              ? 'bg-white dark:bg-gray-700 text-gray-800 dark:text-gray-100 shadow-sm'
              : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300'
            }`}
          title="Projekte"
        >
          <Kanban size={14} />
          <span className="hidden md:block">Projekte</span>
        </button>
      </div>

      {/* Search */}
      {showSearch ? (
        <div className="flex-1 max-w-2xl mx-auto">
          <div className="flex items-center gap-2 bg-gray-100 dark:bg-gray-800 rounded-full px-4 py-1.5 focus-within:bg-white dark:focus-within:bg-gray-700 focus-within:shadow-md transition-all border border-transparent focus-within:border-gray-200 dark:focus-within:border-gray-600">
            <Search size={15} className="text-gray-500 dark:text-gray-400 flex-shrink-0" />
            <input
              type="text"
              placeholder="Notizen durchsuchen"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              className="flex-1 bg-transparent outline-none text-sm text-gray-800 dark:text-gray-100 placeholder-gray-500 dark:placeholder-gray-400"
            />
            {searchQuery && (
              <button onClick={() => onSearchChange('')} className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200">
                <X size={15} />
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="flex-1" />
      )}

      {/* Right actions */}
      <div className="flex items-center gap-1 ml-1">
        <button onClick={onToggleTheme} className="toolbar-btn" title={isDark ? 'Hell' : 'Dunkel'}>
          {isDark ? <SunMedium size={20} /> : <Moon size={20} />}
        </button>
        <button onClick={onOpenSettings} className="toolbar-btn" title="Einstellungen">
          <Settings size={20} />
        </button>
      </div>
    </header>
  )
}

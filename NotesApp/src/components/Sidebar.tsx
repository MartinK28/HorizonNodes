import { Lightbulb, Archive, Trash2, Tag, Cog } from 'lucide-react'
import { ActiveView } from '../types'

interface SidebarProps {
  open: boolean
  activeView: ActiveView
  activeTag: string | null
  tags: string[]
  systemNoteCount?: number
  onViewChange: (view: ActiveView) => void
  onTagSelect: (tag: string) => void
}

export default function Sidebar({
  open,
  activeView,
  activeTag,
  tags,
  systemNoteCount = 0,
  onViewChange,
  onTagSelect,
}: SidebarProps) {
  if (!open) return null

  return (
    <aside className="w-56 flex-shrink-0 h-full overflow-y-auto border-r border-gray-100 dark:border-gray-800 bg-white dark:bg-gray-950 py-3 px-2">
      {/* Main navigation */}
      <nav className="space-y-0.5">
        <button
          className={`sidebar-item w-full ${activeView === 'notes' && !activeTag ? 'active' : ''}`}
          onClick={() => onViewChange('notes')}
        >
          <Lightbulb size={18} className="flex-shrink-0" />
          <span>Notizen</span>
        </button>

        <button
          className={`sidebar-item w-full ${activeView === 'archive' && !activeTag ? 'active' : ''}`}
          onClick={() => onViewChange('archive')}
        >
          <Archive size={18} className="flex-shrink-0" />
          <span>Archiv</span>
        </button>

        <button
          className={`sidebar-item w-full ${activeView === 'trash' && !activeTag ? 'active' : ''}`}
          onClick={() => onViewChange('trash')}
        >
          <Trash2 size={18} className="flex-shrink-0" />
          <span>Papierkorb</span>
        </button>

        <button
          className={`sidebar-item w-full ${activeView === 'system' && !activeTag ? 'active' : ''}`}
          onClick={() => onViewChange('system')}
        >
          <Cog size={18} className="flex-shrink-0" />
          <span>System</span>
        </button>
      </nav>

      {/* Tags */}
      {tags.length > 0 && (
        <div className="mt-4">
          <div className="px-3 mb-1">
            <span className="text-xs font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wider">
              Labels
            </span>
          </div>
          <div className="space-y-0.5">
            {tags.map((tag) => (
              <button
                key={tag}
                className={`sidebar-item w-full ${activeTag === tag ? 'active' : ''}`}
                onClick={() => onTagSelect(tag)}
              >
                <Tag size={16} className="flex-shrink-0" />
                <span className="truncate">{tag}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </aside>
  )
}

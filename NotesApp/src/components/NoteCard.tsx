import { useState, useRef } from 'react'
import {
  Pin,
  PinOff,
  Archive,
  ArchiveRestore,
  Trash2,
  RotateCcw,
  Palette,
} from 'lucide-react'
import { Note, NoteColor } from '../types'
import { getColorOption } from '../utils/noteColors'
import { getPreviewText } from '../utils/markdown'
import ColorPicker from './ColorPicker'
import { ActiveView } from '../types'

interface NoteCardProps {
  note: Note
  activeView: ActiveView
  isDark: boolean
  onOpen: (note: Note) => void
  onPin: (id: string) => void
  onArchive: (id: string) => void
  onDelete: (id: string) => void
  onRestore: (id: string) => void
  onColorChange: (id: string, color: NoteColor) => void
}

export default function NoteCard({
  note,
  activeView,
  isDark,
  onOpen,
  onPin,
  onArchive,
  onDelete,
  onRestore,
  onColorChange,
}: NoteCardProps) {
  const [hovered, setHovered] = useState(false)
  const [showColorPicker, setShowColorPicker] = useState(false)
  const colorPickerRef = useRef<HTMLDivElement>(null)
  const colorOpt = getColorOption(note.color)

  const bgColor = isDark ? colorOpt.darkBg : colorOpt.bg
  const borderColor = isDark ? colorOpt.darkBorder : colorOpt.border

  const previewText = getPreviewText(note.content, 240)
  const isTrash = activeView === 'trash'

  // Task progress (cheap inline regex — no full parser import needed)
  const totalTasks = (note.content.match(/^- \[[ xX]\]/gm) ?? []).length
  const doneTasks = (note.content.match(/^- \[x\]/gmi) ?? []).length
  const taskPct = totalTasks > 0 ? Math.round((doneTasks / totalTasks) * 100) : 0

  const handleAction = (e: React.MouseEvent, fn: () => void) => {
    e.stopPropagation()
    fn()
  }

  return (
    <div
      className="note-card notes-masonry-item group"
      style={{ backgroundColor: bgColor, borderColor, borderWidth: 1 }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => {
        setHovered(false)
        setShowColorPicker(false)
      }}
      onClick={() => !isTrash && onOpen(note)}
    >
      <div className="p-4">
        {/* Pin indicator */}
        {note.pinned && (
          <div className="absolute top-2 right-2 text-gray-400 dark:text-gray-500">
            <Pin size={14} />
          </div>
        )}

        {/* Title */}
        {note.title && (
          <h3 className="font-semibold text-sm mb-1.5 pr-5 text-gray-900 dark:text-gray-100 leading-snug">
            {note.title}
          </h3>
        )}

        {/* Task progress bar */}
        {totalTasks > 0 && (
          <div className="flex items-center gap-2 mt-1 mb-1.5">
            <div className="flex-1 h-1 bg-black/10 dark:bg-white/10 rounded-full overflow-hidden">
              <div
                className="h-full bg-yellow-400 rounded-full transition-all"
                style={{ width: `${taskPct}%` }}
              />
            </div>
            <span className="text-[10px] text-gray-400 dark:text-gray-500 flex-shrink-0 tabular-nums">
              {doneTasks}/{totalTasks}
            </span>
          </div>
        )}

        {/* Content preview */}
        {previewText && (
          <p className="text-xs text-gray-700 dark:text-gray-300 leading-relaxed line-clamp-[10]">
            {previewText}
          </p>
        )}

        {/* Tags */}
        {note.tags.length > 0 && (
          <div className="flex flex-wrap gap-1 mt-2">
            {note.tags.map((tag) => (
              <span key={tag} className="tag-pill text-xs">
                {tag}
              </span>
            ))}
          </div>
        )}

        {/* Action toolbar (visible on hover) */}
        <div
          className={`flex items-center justify-between mt-2 transition-opacity duration-100 ${
            hovered ? 'opacity-100' : 'opacity-0'
          }`}
        >
          <div className="flex items-center gap-0.5">
            {/* Color picker */}
            {!isTrash && (
              <div className="relative">
                <button
                  className="toolbar-btn !p-1.5"
                  title="Farbe ändern"
                  onClick={(e) => handleAction(e, () => setShowColorPicker((v) => !v))}
                >
                  <Palette size={15} />
                </button>
                {showColorPicker && (
                  <div
                    ref={colorPickerRef}
                    className="absolute bottom-8 left-0 z-50 animate-fade-in"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <ColorPicker
                      current={note.color}
                      isDark={isDark}
                      onChange={(color) => {
                        onColorChange(note.id, color)
                        setShowColorPicker(false)
                      }}
                    />
                  </div>
                )}
              </div>
            )}

            {/* Archive / Restore */}
            {!isTrash && (
              <button
                className="toolbar-btn !p-1.5"
                title={note.archived ? 'Aus Archiv entfernen' : 'Archivieren'}
                onClick={(e) => handleAction(e, () => onArchive(note.id))}
              >
                {note.archived ? <ArchiveRestore size={15} /> : <Archive size={15} />}
              </button>
            )}

            {/* Restore from trash */}
            {isTrash && (
              <button
                className="toolbar-btn !p-1.5"
                title="Wiederherstellen"
                onClick={(e) => handleAction(e, () => onRestore(note.id))}
              >
                <RotateCcw size={15} />
              </button>
            )}

            {/* Delete */}
            <button
              className="toolbar-btn !p-1.5 hover:text-red-500"
              title={isTrash ? 'Endgültig löschen' : 'In Papierkorb'}
              onClick={(e) => handleAction(e, () => onDelete(note.id))}
            >
              <Trash2 size={15} />
            </button>
          </div>

          {/* Pin */}
          {!isTrash && (
            <button
              className="toolbar-btn !p-1.5"
              title={note.pinned ? 'Pinnadel entfernen' : 'Pinnadel setzen'}
              onClick={(e) => handleAction(e, () => onPin(note.id))}
            >
              {note.pinned ? <PinOff size={15} /> : <Pin size={15} />}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

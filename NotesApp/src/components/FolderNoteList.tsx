import { useMemo, useState, useCallback } from 'react'
import {
  FileText,
  Pin,
  Tag,
  Plus,
  FolderOpen,
  Folder,
  MoveRight,
  Pencil,
  Trash2,
  Archive,
  ArchiveRestore,
  PinOff,
} from 'lucide-react'
import { Note, NoteColor, FolderNode } from '../types'
import { getColorOption } from '../utils/noteColors'
import { getPreviewText } from '../utils/markdown'
import ContextMenu, { ContextMenuItem } from './ContextMenu'

function getAllFolderPaths(node: FolderNode): { path: string; name: string }[] {
  const result: { path: string; name: string }[] = [{ path: node.path, name: node.name || 'Stammordner' }]
  node.children.forEach(child => result.push(...getAllFolderPaths(child)))
  return result
}

interface FolderNoteListProps {
  allNotes: Note[]
  folderTree: FolderNode | null
  selectedFolderPath: string
  isDark: boolean
  selectedNoteId: string | null
  searchQuery?: string
  onNoteSelect: (note: Note) => void
  onCreateNote: (folderPath: string) => void
  onMoveNote: (noteId: string, targetFolder: string) => Promise<void>
  onRenameNote: (noteId: string, newId: string) => Promise<void>
  onDeleteNote: (noteId: string) => void
  onPinNote: (noteId: string) => void
  onArchiveNote: (noteId: string) => void
}

function formatDate(iso: string): string {
  const d = new Date(iso)
  const now = new Date()
  const diffMs = now.getTime() - d.getTime()
  const diffDays = Math.floor(diffMs / 86400000)

  if (diffDays === 0) {
    return d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })
  } else if (diffDays === 1) {
    return 'Gestern'
  } else if (diffDays < 7) {
    return d.toLocaleDateString('de-DE', { weekday: 'short' })
  } else {
    return d.toLocaleDateString('de-DE', { day: '2-digit', month: 'short', year: '2-digit' })
  }
}

function ColorDot({ color, isDark }: { color: NoteColor; isDark: boolean }) {
  if (color === 'default') return null
  const opt = getColorOption(color)
  return (
    <span
      className="w-2.5 h-2.5 rounded-full flex-shrink-0 border border-black/10"
      style={{ backgroundColor: isDark ? opt.darkBg : opt.bg }}
    />
  )
}

interface NoteRowProps {
  note: Note
  isSelected: boolean
  isDark: boolean
  onClick: () => void
  onContextMenu: (e: React.MouseEvent) => void
}

function NoteRow({ note, isSelected, isDark, onClick, onContextMenu }: NoteRowProps) {
  const preview = getPreviewText(note.content, 80)
  const colorOpt = getColorOption(note.color)
  const borderColor = isDark ? colorOpt.darkBorder : colorOpt.border

  return (
    <div
      onClick={onClick}
      onContextMenu={(e) => { e.preventDefault(); onContextMenu(e) }}
      className={`group flex items-start gap-3 px-4 py-3 cursor-pointer border-b border-gray-100 dark:border-gray-800 transition-colors
        ${isSelected
          ? 'bg-yellow-50 dark:bg-yellow-900/20'
          : 'hover:bg-gray-50 dark:hover:bg-gray-800/50'
        }`}
    >
      {/* Color indicator strip */}
      <div
        className="w-1 self-stretch rounded-full flex-shrink-0 mt-0.5"
        style={{
          backgroundColor: note.color !== 'default'
            ? (isDark ? colorOpt.darkBg : colorOpt.bg)
            : 'transparent',
          border: note.color !== 'default' ? `1px solid ${borderColor}` : 'none',
        }}
      />

      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-0.5">
          {/* Title */}
          <span className={`text-sm font-medium truncate flex-1
            ${isSelected ? 'text-yellow-800 dark:text-yellow-200' : 'text-gray-900 dark:text-gray-100'}`}>
            {note.title || 'Untitled'}
          </span>

          {/* Pin */}
          {note.pinned && (
            <Pin size={11} className="flex-shrink-0 text-gray-400" />
          )}

          {/* Date */}
          <span className="text-[10px] text-gray-400 dark:text-gray-500 flex-shrink-0">
            {formatDate(note.modified)}
          </span>
        </div>

        {/* Preview */}
        {preview && (
          <p className="text-xs text-gray-500 dark:text-gray-400 truncate leading-relaxed">
            {preview}
          </p>
        )}

        {/* Tags */}
        {note.tags.length > 0 && (
          <div className="flex items-center gap-1 mt-1">
            <Tag size={10} className="text-gray-400" />
            {note.tags.slice(0, 3).map((t) => (
              <span key={t} className="text-[10px] text-gray-400 dark:text-gray-500">
                {t}
              </span>
            ))}
            {note.tags.length > 3 && (
              <span className="text-[10px] text-gray-400">+{note.tags.length - 3}</span>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

export default function FolderNoteList({
  allNotes, folderTree, selectedFolderPath, isDark, selectedNoteId, searchQuery,
  onNoteSelect, onCreateNote, onMoveNote, onRenameNote, onDeleteNote, onPinNote, onArchiveNote,
}: FolderNoteListProps) {
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; items: ContextMenuItem[] } | null>(null)

  const handleNoteContextMenu = useCallback((e: React.MouseEvent, note: Note) => {
    const folders = folderTree ? getAllFolderPaths(folderTree) : []
    const moveTargets = folders.filter(f => f.path !== note.folder)
    const items: ContextMenuItem[] = [
      { label: 'Öffnen', icon: <FileText size={14} />, onClick: () => onNoteSelect(note) },
      { label: '', divider: true, onClick: () => {} },
      ...(moveTargets.length > 0
        ? [
            { label: 'Verschieben nach:', icon: <MoveRight size={14} />, onClick: () => {}, disabled: true } as ContextMenuItem,
            ...moveTargets.map(f => ({
              label: `  ${f.name}`, icon: <Folder size={14} />, onClick: () => onMoveNote(note.id, f.path),
            }) as ContextMenuItem),
            { label: '', divider: true, onClick: () => {} } as ContextMenuItem,
          ]
        : []),
      {
        label: note.pinned ? 'Nicht mehr anpinnen' : 'Anpinnen',
        icon: note.pinned ? <PinOff size={14} /> : <Pin size={14} />,
        onClick: () => onPinNote(note.id),
      },
      {
        label: note.archived ? 'Aus Archiv' : 'Archivieren',
        icon: note.archived ? <ArchiveRestore size={14} /> : <Archive size={14} />,
        onClick: () => onArchiveNote(note.id),
      },
      { label: '', divider: true, onClick: () => {} },
      {
        label: 'Datei umbenennen', icon: <Pencil size={14} />,
        onClick: () => {
          const newName = window.prompt('Neuer Dateiname (ohne .md):', note.id)
          if (newName && newName.trim() && newName.trim() !== note.id) onRenameNote(note.id, newName.trim())
        },
      },
      {
        label: 'In Papierkorb', icon: <Trash2 size={14} />, danger: true,
        onClick: () => { if (confirm(`"${note.title || note.id}" in den Papierkorb?`)) onDeleteNote(note.id) },
      },
    ]
    setContextMenu({ x: e.clientX, y: e.clientY, items })
  }, [folderTree, onNoteSelect, onMoveNote, onPinNote, onArchiveNote, onRenameNote, onDeleteNote])
  // Get all subfolder paths under selected folder (for "show all" behavior)
  const notesInFolder = useMemo(() => {
    const fp = selectedFolderPath === '/' ? '' : selectedFolderPath
    let filtered = allNotes.filter(
      (n) =>
        !n.archived &&
        !n.trashed &&
        (n.folder === fp || n.folder.startsWith(fp ? fp + '/' : ''))
    )
    if (searchQuery?.trim()) {
      const q = searchQuery.toLowerCase()
      filtered = filtered.filter(
        (n) => n.title.toLowerCase().includes(q) || n.content.toLowerCase().includes(q)
      )
    }
    return filtered.sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1
      return new Date(b.modified).getTime() - new Date(a.modified).getTime()
    })
  }, [allNotes, selectedFolderPath, searchQuery])

  const folderName = useMemo(() => {
    if (!selectedFolderPath || selectedFolderPath === '/' || selectedFolderPath === '') {
      return 'Alle Notizen'
    }
    return selectedFolderPath.split('/').pop() ?? selectedFolderPath
  }, [selectedFolderPath])

  const pinnedNotes = notesInFolder.filter((n) => n.pinned)
  const otherNotes = notesInFolder.filter((n) => !n.pinned)

  return (
    <div className="flex flex-col h-full overflow-hidden border-r border-gray-100 dark:border-gray-800">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100 dark:border-gray-800 flex-shrink-0">
        <div className="flex items-center gap-2">
          <FolderOpen size={16} className="text-yellow-500" />
          <span className="text-sm font-semibold text-gray-800 dark:text-gray-200">
            {folderName}
          </span>
          <span className="text-xs text-gray-400 dark:text-gray-500">
            {notesInFolder.length}
          </span>
        </div>
        <button
          onClick={() => onCreateNote(
            selectedFolderPath === '/' ? '' : selectedFolderPath
          )}
          className="flex items-center gap-1 text-xs text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200 px-2 py-1 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
          title="Neue Notiz"
        >
          <Plus size={13} />
          Neu
        </button>
      </div>

      {/* Notes list */}
      <div className="flex-1 overflow-y-auto">
        {notesInFolder.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center p-8">
            <FileText size={40} className="text-gray-200 dark:text-gray-700 mb-3" />
            <p className="text-sm text-gray-400 dark:text-gray-500 font-medium">
              Keine Notizen hier
            </p>
            <button
              onClick={() => onCreateNote(
                selectedFolderPath === '/' ? '' : selectedFolderPath
              )}
              className="mt-3 text-xs text-yellow-600 dark:text-yellow-400 hover:underline"
            >
              Erste Notiz erstellen
            </button>
          </div>
        ) : (
          <>
            {pinnedNotes.length > 0 && (
              <div>
                <div className="px-4 py-1.5 text-[10px] font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-widest bg-gray-50/50 dark:bg-gray-900/50">
                  Angeheftet
                </div>
                {pinnedNotes.map((note) => (
                  <NoteRow
                    key={note.id}
                    note={note}
                    isSelected={selectedNoteId === note.id}
                    isDark={isDark}
                    onClick={() => onNoteSelect(note)}
                    onContextMenu={(e) => handleNoteContextMenu(e, note)}
                  />
                ))}
              </div>
            )}
            {otherNotes.length > 0 && (
              <div>
                {pinnedNotes.length > 0 && (
                  <div className="px-4 py-1.5 text-[10px] font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-widest bg-gray-50/50 dark:bg-gray-900/50">
                    Notizen
                  </div>
                )}
                {otherNotes.map((note) => (
                  <NoteRow
                    key={note.id}
                    note={note}
                    isSelected={selectedNoteId === note.id}
                    isDark={isDark}
                    onClick={() => onNoteSelect(note)}
                    onContextMenu={(e) => handleNoteContextMenu(e, note)}
                  />
                ))}
              </div>
            )}
          </>
        )}
      </div>

      {contextMenu && (
        <ContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          items={contextMenu.items}
          onClose={() => setContextMenu(null)}
        />
      )}
    </div>
  )
}

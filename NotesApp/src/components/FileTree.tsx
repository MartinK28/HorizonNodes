import { useState, useRef, useCallback, useEffect } from 'react'
import {
  ChevronRight,
  ChevronDown,
  Folder,
  FolderOpen,
  FolderKanban,
  FileText,
  Plus,
  FolderPlus,
  MoreHorizontal,
  Pencil,
  Trash2,
  ExternalLink,
  MoveRight,
} from 'lucide-react'
import { FolderNode, NoteRef } from '../types'
import { getColorOption } from '../utils/noteColors'
import ContextMenu, { ContextMenuItem } from './ContextMenu'
import { api } from '../api'

interface FileTreeProps {
  tree: FolderNode
  selectedNotePath: string | null
  selectedFolderPath: string | null
  isDark: boolean
  projectFolderPaths?: Set<string>
  onNoteSelect: (note: NoteRef) => void
  onFolderSelect: (folderPath: string) => void
  onCreateNote: (folderPath: string) => void
  onCreateFolder: (parentPath: string, name: string) => Promise<void>
  onRenameFolder: (oldPath: string, newName: string) => Promise<void>
  onDeleteFolder: (folderPath: string) => Promise<void>
  onMoveNote: (noteId: string, targetFolder: string) => Promise<void>
  onRenameNote: (noteId: string, newId: string) => Promise<void>
  onDeleteNote: (noteId: string) => void
}

function getAllFolderPaths(node: FolderNode): { path: string; name: string }[] {
  const result: { path: string; name: string }[] = [{ path: node.path, name: node.name || 'Stammordner' }]
  node.children.forEach(child => result.push(...getAllFolderPaths(child)))
  return result
}

interface ContextMenuState {
  x: number
  y: number
  items: ContextMenuItem[]
}

// ── Inline editable label ────────────────────────────────────────────────────
function InlineEdit({
  value,
  onSave,
  onCancel,
}: {
  value: string
  onSave: (v: string) => void
  onCancel: () => void
}) {
  const [text, setText] = useState(value)
  const ref = useRef<HTMLInputElement>(null)

  useEffect(() => {
    ref.current?.focus()
    ref.current?.select()
  }, [])

  return (
    <input
      ref={ref}
      value={text}
      onChange={(e) => setText(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') onSave(text.trim())
        if (e.key === 'Escape') onCancel()
        e.stopPropagation()
      }}
      onBlur={() => onSave(text.trim() || value)}
      onClick={(e) => e.stopPropagation()}
      className="flex-1 bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-400 rounded px-1 py-0 text-sm outline-none min-w-0"
      style={{ maxWidth: 140 }}
    />
  )
}

// ── Note item in tree ────────────────────────────────────────────────────────
function NoteItem({
  note,
  depth,
  isSelected,
  isDark,
  isRenaming,
  onSelect,
  onContextMenu,
  onRename,
  onCancelRename,
}: {
  note: NoteRef
  depth: number
  isSelected: boolean
  isDark: boolean
  isRenaming: boolean
  onSelect: () => void
  onContextMenu: (e: React.MouseEvent) => void
  onRename: (newId: string) => void
  onCancelRename: () => void
}) {
  const colorOpt = getColorOption(note.color)
  const dotColor = isDark ? colorOpt.darkBg : colorOpt.bg

  return (
    <div
      className={`group flex items-center gap-1.5 py-[3px] pr-2 rounded-md cursor-pointer transition-colors select-none
        ${isSelected
          ? 'bg-yellow-100 dark:bg-yellow-900/30 text-yellow-800 dark:text-yellow-200'
          : 'text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800'
        }`}
      style={{ paddingLeft: depth * 16 + 4 }}
      onClick={!isRenaming ? onSelect : undefined}
      onContextMenu={(e) => { e.preventDefault(); onContextMenu(e) }}
    >
      {/* Spacer for tree alignment */}
      <span className="w-4 flex-shrink-0" />
      <FileText size={13} className="flex-shrink-0 opacity-60" />

      {/* Color dot */}
      {note.color !== 'default' && (
        <span
          className="w-2 h-2 rounded-full flex-shrink-0 border border-black/10"
          style={{ backgroundColor: dotColor }}
        />
      )}

      {isRenaming ? (
        <InlineEdit
          value={note.id}
          onSave={onRename}
          onCancel={onCancelRename}
        />
      ) : (
        <span className="text-xs truncate flex-1">{note.title || 'Untitled'}</span>
      )}

      {note.pinned && !isRenaming && (
        <span className="text-[10px] opacity-50 flex-shrink-0">📌</span>
      )}
    </div>
  )
}

// ── Folder item in tree ──────────────────────────────────────────────────────
function FolderItem({
  node, depth, isSelected, selectedNotePath, isDark, projectFolderPaths,
  onFolderSelect, onNoteSelect, onFolderContextMenu, onNoteContextMenu,
  onCreateNote, onCreateFolder, onRenameFolder, onDeleteFolder,
  renamingNoteId, onNoteRename, onNoteRenameCancel,
}: {
  node: FolderNode; depth: number; isSelected: boolean
  selectedNotePath: string | null; isDark: boolean
  projectFolderPaths?: Set<string>
  onFolderSelect: (p: string) => void
  onNoteSelect: (note: NoteRef) => void
  onFolderContextMenu: (e: React.MouseEvent, path: string, name: string) => void
  onNoteContextMenu: (e: React.MouseEvent, note: NoteRef) => void
  onCreateNote: (folderPath: string) => void
  onCreateFolder: (parentPath: string, name: string) => Promise<void>
  onRenameFolder: (oldPath: string, newName: string) => Promise<void>
  onDeleteFolder: (folderPath: string) => Promise<void>
  renamingNoteId: string | null
  onNoteRename: (note: NoteRef, newId: string) => void
  onNoteRenameCancel: () => void
}) {
  const [expanded, setExpanded] = useState(depth < 2)
  const [isRenaming, setIsRenaming] = useState(false)
  const [isCreatingFolder, setIsCreatingFolder] = useState(false)
  const [newFolderName, setNewFolderName] = useState('')
  const newFolderRef = useRef<HTMLInputElement>(null)

  // Filter out archived/trashed notes from tree display
  const visibleNotes = node.notes.filter(n => !n.archived && !n.trashed)
  const totalItems = node.children.length + visibleNotes.length

  useEffect(() => {
    if (isCreatingFolder) setTimeout(() => newFolderRef.current?.focus(), 50)
  }, [isCreatingFolder])

  // Listen for rename-folder event from context menu
  useEffect(() => {
    const handler = (e: Event) => {
      if ((e as CustomEvent).detail === node.path) setIsRenaming(true)
    }
    window.addEventListener('rename-folder', handler)
    return () => window.removeEventListener('rename-folder', handler)
  }, [node.path])

  const handleFolderRename = async (newName: string) => {
    setIsRenaming(false)
    if (newName && newName !== node.name && node.path !== '') {
      await onRenameFolder(node.path, newName)
    }
  }

  const handleCreateSubfolder = async () => {
    const name = newFolderName.trim()
    setIsCreatingFolder(false); setNewFolderName('')
    if (name) await onCreateFolder(node.path, name)
  }

  const isRoot = node.path === '' || node.path === '/'

  return (
    <div>
      <div
        className={`group flex items-center gap-1 py-[3px] pr-1 rounded-md cursor-pointer transition-colors select-none
          ${isSelected && !isRenaming ? 'bg-yellow-100 dark:bg-yellow-900/30' : 'hover:bg-gray-100 dark:hover:bg-gray-800'}`}
        style={{ paddingLeft: depth * 16 + 4 }}
        onClick={() => { setExpanded(v => !v); onFolderSelect(node.path) }}
        onContextMenu={(e) => { e.preventDefault(); if (!isRoot) onFolderContextMenu(e, node.path, node.name) }}
      >
        <span className="w-4 flex-shrink-0 flex items-center justify-center">
          {totalItems > 0 ? (expanded ? <ChevronDown size={12} className="opacity-60" /> : <ChevronRight size={12} className="opacity-60" />) : <span />}
        </span>
        {projectFolderPaths?.has(node.path)
          ? <FolderKanban size={14} className="flex-shrink-0 text-red-500" />
          : expanded ? <FolderOpen size={14} className="flex-shrink-0 text-yellow-500" /> : <Folder size={14} className="flex-shrink-0 text-yellow-500" />}

        {isRenaming ? (
          <InlineEdit value={node.name} onSave={handleFolderRename} onCancel={() => setIsRenaming(false)} />
        ) : (
          <span
            className={`text-xs font-medium flex-1 truncate ${isSelected ? 'text-yellow-800 dark:text-yellow-200' : 'text-gray-700 dark:text-gray-300'}`}
            onDoubleClick={(e) => { e.stopPropagation(); if (!isRoot) setIsRenaming(true) }}
          >
            {node.name}
          </span>
        )}

        {totalItems > 0 && !isRenaming && (
          <span className="text-[10px] text-gray-400 dark:text-gray-500 flex-shrink-0 mr-0.5">{totalItems}</span>
        )}

        {!isRenaming && (
          <div className="opacity-0 group-hover:opacity-100 flex items-center gap-0.5 flex-shrink-0">
            <button className="p-0.5 rounded hover:bg-black/10 dark:hover:bg-white/10 text-gray-500" title="Neue Notiz hier" onClick={(e) => { e.stopPropagation(); onCreateNote(node.path) }}>
              <Plus size={12} />
            </button>
            <button className="p-0.5 rounded hover:bg-black/10 dark:hover:bg-white/10 text-gray-500" title="Neuer Unterordner" onClick={(e) => { e.stopPropagation(); setExpanded(true); setIsCreatingFolder(true) }}>
              <FolderPlus size={12} />
            </button>
            {!isRoot && (
              <button className="p-0.5 rounded hover:bg-black/10 dark:hover:bg-white/10 text-gray-500" title="Mehr Optionen" onClick={(e) => { e.stopPropagation(); onFolderContextMenu(e, node.path, node.name) }}>
                <MoreHorizontal size={12} />
              </button>
            )}
          </div>
        )}
      </div>

      {expanded && (
        <div>
          {isCreatingFolder && (
            <div className="flex items-center gap-1.5 py-1 pr-2" style={{ paddingLeft: (depth + 1) * 16 + 4 }}>
              <span className="w-4 flex-shrink-0" />
              <Folder size={13} className="flex-shrink-0 text-yellow-500" />
              <input
                ref={newFolderRef} type="text" placeholder="Ordnername…"
                value={newFolderName} onChange={(e) => setNewFolderName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleCreateSubfolder()
                  if (e.key === 'Escape') { setIsCreatingFolder(false); setNewFolderName('') }
                  e.stopPropagation()
                }}
                onBlur={handleCreateSubfolder}
                className="flex-1 text-xs bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-400 rounded px-1 py-0.5 outline-none"
              />
            </div>
          )}

          {node.children.map((child) => (
            <FolderItem
              key={child.path} node={child} depth={depth + 1} isSelected={false}
              selectedNotePath={selectedNotePath} isDark={isDark}
              projectFolderPaths={projectFolderPaths}
              onFolderSelect={onFolderSelect} onNoteSelect={onNoteSelect}
              onFolderContextMenu={onFolderContextMenu} onNoteContextMenu={onNoteContextMenu}
              onCreateNote={onCreateNote} onCreateFolder={onCreateFolder}
              onRenameFolder={onRenameFolder} onDeleteFolder={onDeleteFolder}
              renamingNoteId={renamingNoteId}
              onNoteRename={onNoteRename} onNoteRenameCancel={onNoteRenameCancel}
            />
          ))}

          {visibleNotes.map((note) => (
            <NoteItem
              key={note.id} note={note} depth={depth + 1}
              isSelected={selectedNotePath === note.filePath} isDark={isDark}
              isRenaming={renamingNoteId === note.id}
              onSelect={() => onNoteSelect(note)}
              onContextMenu={(e) => onNoteContextMenu(e, note)}
              onRename={(newId) => onNoteRename(note, newId)}
              onCancelRename={onNoteRenameCancel}
            />
          ))}
        </div>
      )}
    </div>
  )
}

// ── Main FileTree component ───────────────────────────────────────────────────
export default function FileTree({
  tree, selectedNotePath, selectedFolderPath, isDark, projectFolderPaths,
  onNoteSelect, onFolderSelect, onCreateNote, onCreateFolder,
  onRenameFolder, onDeleteFolder, onMoveNote, onRenameNote, onDeleteNote,
}: FileTreeProps) {
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null)
  const [isCreatingRootFolder, setIsCreatingRootFolder] = useState(false)
  const [newRootFolderName, setNewRootFolderName] = useState('')
  const [renamingNoteId, setRenamingNoteId] = useState<string | null>(null)
  const rootFolderInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (isCreatingRootFolder) setTimeout(() => rootFolderInputRef.current?.focus(), 50)
  }, [isCreatingRootFolder])

  const handleFolderContextMenu = useCallback((e: React.MouseEvent, folderPath: string, name: string) => {
    e.preventDefault(); e.stopPropagation()
    const items: ContextMenuItem[] = [
      { label: 'Neue Notiz hier', icon: <Plus size={14} />, onClick: () => onCreateNote(folderPath) },
      { label: 'Neuer Unterordner', icon: <FolderPlus size={14} />, onClick: () => onCreateFolder(folderPath, 'Neuer Ordner') },
      { label: '', divider: true, onClick: () => {} },
      {
        label: 'Umbenennen', icon: <Pencil size={14} />,
        onClick: () => window.dispatchEvent(new CustomEvent('rename-folder', { detail: folderPath })),
        disabled: folderPath === '',
      },
      { label: 'Im Explorer öffnen', icon: <ExternalLink size={14} />, onClick: () => api.shell.openPath(folderPath) },
      { label: '', divider: true, onClick: () => {} },
      {
        label: 'Ordner löschen', icon: <Trash2 size={14} />, danger: true, disabled: folderPath === '',
        onClick: () => { if (confirm(`Ordner "${name}" wirklich löschen?\nAlle Notizen darin werden in den Papierkorb verschoben.`)) onDeleteFolder(folderPath) },
      },
    ]
    setContextMenu({ x: e.clientX, y: e.clientY, items })
  }, [onCreateNote, onCreateFolder, onDeleteFolder])

  const handleNoteContextMenu = useCallback((e: React.MouseEvent, note: NoteRef) => {
    e.preventDefault(); e.stopPropagation()
    const folders = getAllFolderPaths(tree)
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
      { label: 'Datei umbenennen', icon: <Pencil size={14} />, onClick: () => { setContextMenu(null); setRenamingNoteId(note.id) } },
      {
        label: 'In Papierkorb', icon: <Trash2 size={14} />, danger: true,
        onClick: () => { if (confirm(`"${note.title || note.id}" in den Papierkorb?`)) onDeleteNote(note.id) },
      },
    ]
    setContextMenu({ x: e.clientX, y: e.clientY, items })
  }, [tree, onNoteSelect, onMoveNote, onDeleteNote])

  const handleNoteRename = useCallback((note: NoteRef, newId: string) => {
    setRenamingNoteId(null)
    if (newId && newId !== note.id) onRenameNote(note.id, newId)
  }, [onRenameNote])

  const handleCreateRootFolder = async () => {
    const name = newRootFolderName.trim()
    setIsCreatingRootFolder(false); setNewRootFolderName('')
    if (name) await onCreateFolder('', name)
  }

  return (
    <div className="flex flex-col h-full overflow-hidden">
      <div className="flex-1 overflow-y-auto py-2 px-2">
        <FolderItem
          node={tree} depth={0}
          isSelected={selectedFolderPath === '' || selectedFolderPath === '/'}
          selectedNotePath={selectedNotePath} isDark={isDark}
          projectFolderPaths={projectFolderPaths}
          onFolderSelect={onFolderSelect} onNoteSelect={onNoteSelect}
          onFolderContextMenu={handleFolderContextMenu}
          onNoteContextMenu={handleNoteContextMenu}
          onCreateNote={onCreateNote} onCreateFolder={onCreateFolder}
          onRenameFolder={onRenameFolder} onDeleteFolder={onDeleteFolder}
          renamingNoteId={renamingNoteId}
          onNoteRename={handleNoteRename}
          onNoteRenameCancel={() => setRenamingNoteId(null)}
        />

        {/* New root folder input */}
        {isCreatingRootFolder && (
          <div className="flex items-center gap-1.5 py-1 px-2 mt-1">
            <Folder size={13} className="flex-shrink-0 text-yellow-500" />
            <input
              ref={rootFolderInputRef}
              type="text"
              placeholder="Ordnername…"
              value={newRootFolderName}
              onChange={(e) => setNewRootFolderName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleCreateRootFolder()
                if (e.key === 'Escape') {
                  setIsCreatingRootFolder(false)
                  setNewRootFolderName('')
                }
              }}
              onBlur={handleCreateRootFolder}
              className="flex-1 text-xs bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-400 rounded px-1 py-0.5 outline-none"
            />
          </div>
        )}
      </div>

      {/* Bottom toolbar */}
      <div className="border-t border-gray-100 dark:border-gray-800 px-3 py-2 flex items-center gap-2">
        <button
          onClick={() => onCreateNote('')}
          className="flex items-center gap-1.5 text-xs text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200 transition-colors"
          title="Neue Notiz im Stammordner"
        >
          <Plus size={13} />
          Notiz
        </button>
        <button
          onClick={() => {
            setIsCreatingRootFolder(true)
          }}
          className="flex items-center gap-1.5 text-xs text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200 transition-colors"
          title="Neuer Ordner"
        >
          <FolderPlus size={13} />
          Ordner
        </button>
      </div>

      {/* Context menu */}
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

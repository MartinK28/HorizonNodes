import { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import ReactDOM from 'react-dom'
import {
  X, Maximize2, Minimize2, Pin, PinOff, Archive, ArchiveRestore, Trash2,
  Palette, Eye, Edit3, Tag, FolderOpen, Folder,
  Bold, Italic, List, ListOrdered, Heading2, Code, Minus, Pencil, Check,
  Link2, Link2Off, ChevronDown, ChevronRight, CheckSquare, CalendarDays,
} from 'lucide-react'
import { Note, NoteColor, FolderNode } from '../types'
import { api } from '../api'
import { getColorOption } from '../utils/noteColors'
import { renderMarkdown, renderMarkdownWithTasks, localImageUrl } from '../utils/markdown'
import { findUnlinkedMentions } from '../utils/backlinks'
import { toggleTaskInContent, getTodayISO } from '../utils/tasks'
import ColorPicker from './ColorPicker'

interface NoteEditorProps {
  note: Note
  isNew: boolean
  isDark: boolean
  mode: 'modal' | 'inline'
  onSave: (note: Partial<Note>) => Promise<void>
  onClose: () => void
  onDelete: (id: string) => void
  onPin: (id: string) => void
  onArchive: (id: string) => void
  onColorChange: (id: string, color: NoteColor) => void
  folderTree?: FolderNode | null
  onMove?: (noteId: string, targetFolder: string) => Promise<void>
  onRenameNote?: (noteId: string, newId: string) => Promise<void>
  allNotes?: Note[]
  backlinkIndex?: Map<string, Note[]>
  onOpenNote?: (note: Note) => void
  notesDir?: string
}

function useDebounce<T>(value: T, delay: number): T {
  const [debouncedValue, setDebouncedValue] = useState<T>(value)
  useEffect(() => {
    const t = setTimeout(() => setDebouncedValue(value), delay)
    return () => clearTimeout(t)
  }, [value, delay])
  return debouncedValue
}

export default function NoteEditor({
  note, isNew, isDark, mode,
  onSave, onClose, onDelete, onPin, onArchive, onColorChange,
  folderTree, onMove, onRenameNote,
  allNotes, backlinkIndex, onOpenNote,
  notesDir,
}: NoteEditorProps) {
  const [title, setTitle] = useState(note.title)
  const [content, setContent] = useState(note.content)
  const [tags, setTags] = useState<string[]>(note.tags)
  const [color, setColor] = useState<NoteColor>(note.color)
  const [viewMode, setViewMode] = useState<'edit' | 'preview' | 'split'>('edit')
  const [showColorPicker, setShowColorPicker] = useState(false)
  const [colorPickerPos, setColorPickerPos] = useState<{ top: number; right: number } | null>(null)
  const [showTagInput, setShowTagInput] = useState(false)
  const [showFolderPicker, setShowFolderPicker] = useState(false)
  const [isRenamingFile, setIsRenamingFile] = useState(false)
  const [renameValue, setRenameValue] = useState('')
  const [tagInput, setTagInput] = useState('')
  const [currentNote, setCurrentNote] = useState(note)
  const [editorFont, setEditorFont] = useState<'mono' | 'sans' | 'serif'>('mono')
  const [isMaximized, setIsMaximized] = useState(false)
  const [modalSize, setModalSize] = useState({ width: 900, height: 640 })

  // Wiki-link autocomplete
  const [wikiSuggestions, setWikiSuggestions] = useState<Note[]>([])
  const [wikiSuggestionIndex, setWikiSuggestionIndex] = useState(0)
  const [wikiQueryStart, setWikiQueryStart] = useState<number | null>(null)
  const [wikiDropdownPos, setWikiDropdownPos] = useState<{ x: number; y: number } | null>(null)

  // Date / priority autocomplete
  const [showDateAC, setShowDateAC] = useState(false)
  const [showPrioAC, setShowPrioAC] = useState(false)
  const [acStartIdx, setAcStartIdx] = useState(0)
  const [acDropdownPos, setAcDropdownPos] = useState<{ x: number; y: number } | null>(null)

  // Knowledge panels
  const [showBacklinks, setShowBacklinks] = useState(true)
  const [showUnlinked, setShowUnlinked] = useState(true)

  // Compute absolute folder path for resolving relative image src attributes in preview
  const imageBaseDir = notesDir
    ? (currentNote.folder ? `${notesDir}/${currentNote.folder}` : notesDir)
    : undefined

  const db = { title: useDebounce(title, 600), content: useDebounce(content, 600), tags: useDebounce(tags, 600), color: useDebounce(color, 300) }
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const paletteButtonRef = useRef<HTMLButtonElement>(null)
  const colorPickerRef = useRef<HTMLDivElement>(null)
  const wikiDropdownRef = useRef<HTMLDivElement>(null)
  const acDropdownRef = useRef<HTMLDivElement>(null)
  const isResizing = useRef(false)
  const resizeStart = useRef({ x: 0, y: 0, w: 0, h: 0 })
  const isFirstRender = useRef(true)
  const isSaving = useRef(false)

  // Undo / Redo stack
  const undoStackRef = useRef<{ content: string; sel: number }[]>([{ content: note.content, sel: 0 }])
  const undoIndexRef = useRef<number>(0)

  const fontStyles: Record<string, React.CSSProperties> = {
    mono: { fontFamily: "'JetBrains Mono','Fira Code',monospace", fontSize: 13 },
    sans: { fontFamily: 'system-ui,-apple-system,BlinkMacSystemFont,sans-serif', fontSize: 14 },
    serif: { fontFamily: 'Georgia,Cambria,"Times New Roman",serif', fontSize: 14 },
  }

  const colorOpt = getColorOption(color)
  const bgColor = mode === 'inline'
    ? undefined
    : (isDark ? colorOpt.darkBg : colorOpt.bg)
  const borderColor = isDark ? colorOpt.darkBorder : colorOpt.border

  // Reset when note changes
  useEffect(() => {
    setTitle(note.title)
    setContent(note.content)
    setTags(note.tags)
    setColor(note.color)
    setCurrentNote(note)
    isFirstRender.current = true
    setWikiSuggestions([])
    setWikiQueryStart(null)
    undoStackRef.current = [{ content: note.content, sel: 0 }]
    undoIndexRef.current = 0
  }, [note.id])

  // Auto-save
  useEffect(() => {
    if (isFirstRender.current) { isFirstRender.current = false; return }
    if (isSaving.current) return
    if (!db.title && !db.content) return
    const doSave = async () => {
      isSaving.current = true
      try {
        const updated = await api.notes.save({
          ...currentNote, title: db.title, content: db.content, tags: db.tags, color: db.color,
        })
        setCurrentNote(updated)
        onSave(updated)
      } catch (e) { console.error('Auto-save failed:', e) }
      finally { isSaving.current = false }
    }
    doSave()
  }, [db.title, db.content, db.tags, db.color])

  useEffect(() => {
    if (viewMode === 'edit') textareaRef.current?.focus()
  }, [viewMode, currentNote.id])

  const handleClose = useCallback(async () => {
    if (isNew && (title || content)) {
      await api.notes.save({ ...currentNote, title, content, tags, color })
    }
    onClose()
  }, [isNew, title, content, tags, color, currentNote, onClose])

  // Keyboard shortcuts (modal only)
  useEffect(() => {
    if (mode !== 'modal') return
    const handle = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleClose()
      if ((e.ctrlKey || e.metaKey) && e.key === 's') {
        e.preventDefault()
        api.notes.save({ ...currentNote, title, content, tags, color })
          .then(saved => { setCurrentNote(saved); onSave(saved) })
      }
    }
    window.addEventListener('keydown', handle)
    return () => window.removeEventListener('keydown', handle)
  }, [mode, handleClose, title, content, tags, color, currentNote, onSave])

  // Close color picker on outside click
  useEffect(() => {
    if (!showColorPicker) return
    const handler = (e: MouseEvent) => {
      if (
        paletteButtonRef.current && !paletteButtonRef.current.contains(e.target as Node) &&
        colorPickerRef.current && !colorPickerRef.current.contains(e.target as Node)
      ) {
        setShowColorPicker(false)
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [showColorPicker])

  // Update wiki dropdown position when suggestions change
  useEffect(() => {
    if (wikiSuggestions.length === 0 || !textareaRef.current) {
      setWikiDropdownPos(null)
      return
    }
    const ta = textareaRef.current
    const rect = ta.getBoundingClientRect()
    const textBefore = content.slice(0, ta.selectionStart)
    const linesBefore = textBefore.split('\n').length - 1
    const lineHeight = (fontStyles[editorFont].fontSize as number ?? 13) * 1.65
    const approxY = rect.top + (linesBefore * lineHeight - ta.scrollTop) + lineHeight + 6
    const dropdownH = Math.min(8, wikiSuggestions.length) * 40 + 36
    const finalY = approxY + dropdownH > window.innerHeight - 16
      ? approxY - dropdownH - lineHeight - 4
      : approxY
    setWikiDropdownPos({ x: rect.left + 16, y: Math.max(8, finalY) })
  }, [wikiSuggestions.length])

  // All content changes go through here so undo/redo works for typing AND toolbar ops
  const updateContent = useCallback((newContent: string, cursor?: number) => {
    const sel = cursor ?? (textareaRef.current?.selectionStart ?? 0)
    undoStackRef.current = undoStackRef.current.slice(0, undoIndexRef.current + 1)
    undoStackRef.current.push({ content: newContent, sel })
    if (undoStackRef.current.length > 500) undoStackRef.current = undoStackRef.current.slice(-300)
    undoIndexRef.current = undoStackRef.current.length - 1
    setContent(newContent)
  }, [])

  // Markdown toolbar helpers
  const insertMarkdown = (prefix: string, suffix = '', placeholder = 'Text') => {
    const ta = textareaRef.current
    if (!ta) return
    const start = ta.selectionStart, end = ta.selectionEnd
    const selected = content.slice(start, end) || placeholder
    const newContent = content.slice(0, start) + prefix + selected + suffix + content.slice(end)
    updateContent(newContent)
    setTimeout(() => { ta.focus(); ta.setSelectionRange(start + prefix.length, start + prefix.length + selected.length) }, 0)
  }

  const insertLine = (prefix: string) => {
    const ta = textareaRef.current
    if (!ta) return
    const start = ta.selectionStart
    const end = ta.selectionEnd
    if (start !== end) {
      const before = content.slice(0, start)
      const selected = content.slice(start, end)
      const after = content.slice(end)
      const prefixed = selected.split('\n').map(l => prefix + l).join('\n')
      updateContent(before + prefixed + after)
      setTimeout(() => { ta.focus(); ta.setSelectionRange(start, start + prefixed.length) }, 0)
      return
    }
    const lineStart = content.lastIndexOf('\n', start - 1) + 1
    if (content.slice(lineStart).startsWith(prefix)) {
      const newContent = content.slice(0, lineStart) + content.slice(lineStart + prefix.length)
      updateContent(newContent)
      setTimeout(() => { ta.focus(); ta.setSelectionRange(Math.max(lineStart, start - prefix.length), Math.max(lineStart, start - prefix.length)) }, 0)
    } else {
      const newContent = content.slice(0, lineStart) + prefix + content.slice(lineStart)
      updateContent(newContent)
      setTimeout(() => { ta.focus(); ta.setSelectionRange(start + prefix.length, start + prefix.length) }, 0)
    }
  }

  // Wiki-link: insert selected suggestion
  const insertWikiLink = useCallback((n: Note) => {
    const ta = textareaRef.current
    if (!ta || wikiQueryStart === null) return
    const cursorPos = ta.selectionStart
    const insertion = `[[${n.title || n.id}]]`
    const newContent = content.slice(0, wikiQueryStart) + insertion + content.slice(cursorPos)
    updateContent(newContent)
    setWikiSuggestions([])
    setWikiQueryStart(null)
    const newPos = wikiQueryStart + insertion.length
    setTimeout(() => { ta.focus(); ta.setSelectionRange(newPos, newPos) }, 0)
  }, [content, wikiQueryStart])

  // Insert [[Title]] link for unlinked mention
  const linkUnlinkedMention = useCallback((n: Note) => {
    const title = n.title
    const re = new RegExp(`(?<!\\[\\[)${title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?!\\]\\])`, 'i')
    const newContent = content.replace(re, `[[${title}]]`)
    if (newContent !== content) updateContent(newContent)
  }, [content, updateContent])

  // Date helpers
  const getTomorrowISO = () => { const d = new Date(); d.setDate(d.getDate() + 1); return d.toISOString().slice(0, 10) }
  const getInDaysISO = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10) }

  // Compute dropdown position relative to cursor in textarea
  const computeACPos = useCallback(() => {
    const ta = textareaRef.current
    if (!ta) return null
    const rect = ta.getBoundingClientRect()
    const textBefore = ta.value.slice(0, ta.selectionStart)
    const linesBefore = textBefore.split('\n').length - 1
    const fontSize = editorFont === 'mono' ? 13 : 14
    const lineHeight = fontSize * 1.65
    const approxY = rect.top + (linesBefore * lineHeight - ta.scrollTop) + lineHeight + 6
    const dropdownH = 170
    const finalY = approxY + dropdownH > window.innerHeight - 16
      ? approxY - dropdownH - lineHeight - 4
      : approxY
    return { x: rect.left + 16, y: Math.max(8, finalY) }
  }, [editorFont])

  const insertDateAC = useCallback((isoDate: string) => {
    const ta = textareaRef.current
    if (!ta) return
    const cursorPos = ta.selectionStart
    const insertion = `@${isoDate}`
    const newContent = content.slice(0, acStartIdx) + insertion + content.slice(cursorPos)
    updateContent(newContent)
    setShowDateAC(false)
    const newPos = acStartIdx + insertion.length
    setTimeout(() => { ta.focus(); ta.setSelectionRange(newPos, newPos) }, 0)
  }, [content, acStartIdx, updateContent])

  const insertPrioAC = useCallback((p: string) => {
    const ta = textareaRef.current
    if (!ta) return
    const cursorPos = ta.selectionStart
    const insertion = `!${p}`
    const newContent = content.slice(0, acStartIdx) + insertion + content.slice(cursorPos)
    updateContent(newContent)
    setShowPrioAC(false)
    const newPos = acStartIdx + insertion.length
    setTimeout(() => { ta.focus(); ta.setSelectionRange(newPos, newPos) }, 0)
  }, [content, acStartIdx, updateContent])

  // Combined textarea onChange: update content + detect [[ / @ / !
  const handleTextareaChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const newContent = e.target.value
    updateContent(newContent, e.target.selectionStart)

    const cursorPos = e.target.selectionStart
    const textBefore = newContent.slice(0, cursorPos)
    const wikiMatch = textBefore.match(/\[\[([^\]]*)$/)

    if (wikiMatch) {
      if (allNotes) {
        const query = wikiMatch[1].toLowerCase()
        const queryStart = cursorPos - wikiMatch[0].length
        const suggestions = allNotes
          .filter(n => !n.trashed && !n.archived && n.id !== currentNote.id && n.title.trim())
          .filter(n => !query || n.title.toLowerCase().includes(query) || n.id.includes(query))
          .sort((a, b) => {
            const aStart = a.title.toLowerCase().startsWith(query) ? -1 : 0
            const bStart = b.title.toLowerCase().startsWith(query) ? -1 : 0
            return aStart - bStart || a.title.localeCompare(b.title)
          })
          .slice(0, 8)
        setWikiSuggestions(suggestions)
        setWikiSuggestionIndex(0)
        setWikiQueryStart(queryStart)
      }
      setShowDateAC(false)
      setShowPrioAC(false)
    } else {
      setWikiSuggestions([])
      setWikiQueryStart(null)

      // @/! autocomplete — only on task lines
      const lineStart = textBefore.lastIndexOf('\n') + 1
      const currentLine = textBefore.slice(lineStart)
      if (/^\s*- \[[ xX]\] /.test(currentLine)) {
        const atTrigger = textBefore.match(/@[\d-T:]*$/)
        const bangTrigger = !atTrigger ? textBefore.match(/![\w]*$/) : null
        if (atTrigger) {
          setShowDateAC(true)
          setShowPrioAC(false)
          setAcStartIdx(cursorPos - atTrigger[0].length)
          setAcDropdownPos(computeACPos())
        } else if (bangTrigger) {
          setShowPrioAC(true)
          setShowDateAC(false)
          setAcStartIdx(cursorPos - bangTrigger[0].length)
          setAcDropdownPos(computeACPos())
        } else {
          setShowDateAC(false)
          setShowPrioAC(false)
        }
      } else {
        setShowDateAC(false)
        setShowPrioAC(false)
      }
    }
  }

  // Keyboard: wiki autocomplete + list continuation
  const handleTextareaKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // Undo / Redo
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key === 'z') {
      e.preventDefault()
      if (undoIndexRef.current > 0) {
        undoIndexRef.current--
        const { content: prev, sel } = undoStackRef.current[undoIndexRef.current]
        setContent(prev)
        requestAnimationFrame(() => { textareaRef.current?.setSelectionRange(sel, sel) })
      }
      return
    }
    if ((e.ctrlKey || e.metaKey) && (e.key === 'y' || (e.shiftKey && e.key === 'z'))) {
      e.preventDefault()
      if (undoIndexRef.current < undoStackRef.current.length - 1) {
        undoIndexRef.current++
        const { content: next, sel } = undoStackRef.current[undoIndexRef.current]
        setContent(next)
        requestAnimationFrame(() => { textareaRef.current?.setSelectionRange(sel, sel) })
      }
      return
    }

    // Wiki autocomplete navigation
    if (wikiSuggestions.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault()
        setWikiSuggestionIndex(i => Math.min(i + 1, wikiSuggestions.length - 1))
        return
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault()
        setWikiSuggestionIndex(i => Math.max(i - 1, 0))
        return
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault()
        insertWikiLink(wikiSuggestions[wikiSuggestionIndex])
        return
      }
      if (e.key === 'Escape') {
        setWikiSuggestions([])
        setWikiQueryStart(null)
        return
      }
    }

    // Close date/prio AC on Escape
    if ((showDateAC || showPrioAC) && e.key === 'Escape') {
      setShowDateAC(false)
      setShowPrioAC(false)
      return
    }

    // List continuation on Enter
    if (e.key !== 'Enter') return
    const ta = textareaRef.current!
    const start = ta.selectionStart
    const lineStart = content.lastIndexOf('\n', start - 1) + 1
    const currentLine = content.slice(lineStart, start)

    // Task checkbox continuation — must come before generic list handler
    const taskCheckMatch = currentLine.match(/^(\s*)- \[[ xX]\] (.*)$/)
    if (taskCheckMatch) {
      const itemContent = taskCheckMatch[2]
      e.preventDefault()
      if (!itemContent.trim()) {
        // Empty task — break out of list
        const newContent = content.slice(0, lineStart) + '\n' + content.slice(start)
        updateContent(newContent)
        setTimeout(() => { ta.focus(); ta.setSelectionRange(lineStart + 1, lineStart + 1) }, 0)
      } else {
        const indent = taskCheckMatch[1]
        const newPrefix = `${indent}- [ ] `
        const newContent = content.slice(0, start) + '\n' + newPrefix + content.slice(start)
        updateContent(newContent)
        const newPos = start + 1 + newPrefix.length
        setTimeout(() => { ta.focus(); ta.setSelectionRange(newPos, newPos) }, 0)
      }
      return
    }

    const listMatch = currentLine.match(/^(\s*)([-*]|\d+\.)\s/)
    if (!listMatch) return
    const itemContent = currentLine.slice(listMatch[0].length)
    e.preventDefault()
    if (itemContent.trim() === '') {
      const newContent = content.slice(0, lineStart) + '\n' + content.slice(start)
      updateContent(newContent)
      setTimeout(() => { ta.focus(); ta.setSelectionRange(lineStart + 1, lineStart + 1) }, 0)
    } else {
      const numMatch = listMatch[2].match(/^(\d+)\./)
      const nextPrefix = numMatch
        ? listMatch[1] + (parseInt(numMatch[1]) + 1) + '. '
        : listMatch[1] + listMatch[2] + ' '
      const newContent = content.slice(0, start) + '\n' + nextPrefix + content.slice(start)
      updateContent(newContent)
      const newPos = start + 1 + nextPrefix.length
      setTimeout(() => { ta.focus(); ta.setSelectionRange(newPos, newPos) }, 0)
    }
  }

  // Tags
  const addTag = () => {
    const t = tagInput.trim().toLowerCase()
    if (t && !tags.includes(t)) setTags(prev => [...prev, t])
    setTagInput('')
  }
  const removeTag = (tag: string) => setTags(prev => prev.filter(t => t !== tag))

  // Color picker
  const handlePaste = useCallback(async (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = Array.from(e.clipboardData.items)
    const imageItem = items.find(item => item.type.startsWith('image/'))
    if (!imageItem) return
    e.preventDefault()
    const file = imageItem.getAsFile()
    if (!file) return
    const reader = new FileReader()
    reader.onload = async () => {
      try {
        const dataUrl = reader.result as string
        const ext = file.type.split('/')[1]?.replace('jpeg', 'jpg') || 'png'
        const fileName = `img-${Date.now()}.${ext}`
        const folderPath = currentNote.folder || ''
        const relPath = await api.images.save({ data: dataUrl, fileName, folderPath })
        const markdown = `![](${relPath})`
        const ta = textareaRef.current
        if (ta) {
          const start = ta.selectionStart
          const newContent = content.slice(0, start) + markdown + content.slice(ta.selectionEnd)
          updateContent(newContent)
          requestAnimationFrame(() => {
            ta.setSelectionRange(start + markdown.length, start + markdown.length)
          })
        } else {
          updateContent(content + '\n' + markdown)
        }
      } catch (err) {
        console.error('Image paste failed:', err)
      }
    }
    reader.readAsDataURL(file)
  }, [content, currentNote.folder, updateContent])

  const handlePaletteClick = () => {
    if (showColorPicker) { setShowColorPicker(false); return }
    const btn = paletteButtonRef.current
    if (btn) {
      const rect = btn.getBoundingClientRect()
      setColorPickerPos({ top: rect.bottom + 8, right: window.innerWidth - rect.right })
    }
    setShowColorPicker(true)
  }
  const handleColorChange = (newColor: NoteColor) => {
    setColor(newColor); setShowColorPicker(false)
    if (currentNote.id) onColorChange(currentNote.id, newColor)
  }

  // Resize drag handler
  const handleResizeMouseDown = (e: React.MouseEvent) => {
    e.preventDefault()
    isResizing.current = true
    resizeStart.current = { x: e.clientX, y: e.clientY, w: modalSize.width, h: modalSize.height }
    const onMove = (ev: MouseEvent) => {
      if (!isResizing.current) return
      setModalSize({
        width: Math.max(480, resizeStart.current.w + ev.clientX - resizeStart.current.x),
        height: Math.max(360, resizeStart.current.h + ev.clientY - resizeStart.current.y),
      })
    }
    const onUp = () => {
      isResizing.current = false
      document.removeEventListener('mousemove', onMove)
      document.removeEventListener('mouseup', onUp)
    }
    document.addEventListener('mousemove', onMove)
    document.addEventListener('mouseup', onUp)
  }

  // Preview click: navigate wiki-links + toggle task checkboxes
  const handlePreviewClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement

    // Task checkbox toggle
    const checkbox = target.classList.contains('task-checkbox')
      ? target as HTMLInputElement
      : target.closest('.task-checkbox') as HTMLInputElement | null
    if (checkbox) {
      e.preventDefault()
      const lineIndex = parseInt(checkbox.getAttribute('data-line') ?? '-1')
      if (lineIndex >= 0) {
        const newContent = toggleTaskInContent(content, lineIndex)
        updateContent(newContent)
      }
      return
    }

    // Wiki-link navigation
    if (target.classList.contains('wiki-link')) {
      e.preventDefault()
      const noteId = target.getAttribute('data-note-id')
      if (noteId && onOpenNote && allNotes) {
        const found = allNotes.find(n => n.id === noteId)
        if (found) onOpenNote(found)
      }
    }
  }

  // Collect all folders for move picker
  const allFolders: { path: string; name: string }[] = []
  const collectFolders = (node: FolderNode) => {
    allFolders.push({ path: node.path, name: node.name || 'Stammordner' })
    node.children.forEach(collectFolders)
  }
  if (folderTree) collectFolders(folderTree)

  // Knowledge panels data
  const backlinks = backlinkIndex?.get(currentNote.id) ?? []
  const unlinkedMentions = useMemo(() =>
    allNotes && content ? findUnlinkedMentions(content, currentNote.id, allNotes) : [],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [content, currentNote.id, allNotes?.length]
  )

  // ─────────────────────────────────────────────────────────────────
  const toolbarSection = (
    <div className="flex items-center gap-0.5 px-3 py-1.5 border-b border-black/5 dark:border-white/10 flex-wrap flex-shrink-0">
      <div className="flex items-center gap-0.5 mr-2 border-r border-black/10 dark:border-white/10 pr-2">
        <button className={`toolbar-btn !p-1.5 ${viewMode === 'edit' ? 'bg-black/10 dark:bg-white/15' : ''}`} title="Bearbeiten" onClick={() => setViewMode('edit')}><Edit3 size={15} /></button>
        <button className={`toolbar-btn !p-1.5 ${viewMode === 'split' ? 'bg-black/10 dark:bg-white/15' : ''}`} title="Geteilte Ansicht" onClick={() => setViewMode('split')}><span className="text-xs font-mono font-bold">⊞</span></button>
        <button className={`toolbar-btn !p-1.5 ${viewMode === 'preview' ? 'bg-black/10 dark:bg-white/15' : ''}`} title="Vorschau" onClick={() => setViewMode('preview')}><Eye size={15} /></button>
      </div>
      <button className="toolbar-btn !p-1.5" title="Fett" onClick={() => insertMarkdown('**', '**', 'Fett')}><Bold size={15} /></button>
      <button className="toolbar-btn !p-1.5" title="Kursiv" onClick={() => insertMarkdown('*', '*', 'Kursiv')}><Italic size={15} /></button>
      <button className="toolbar-btn !p-1.5" title="Überschrift H2" onClick={() => insertLine('## ')}><Heading2 size={15} /></button>
      <button className="toolbar-btn !p-1.5" title="Code" onClick={() => insertMarkdown('`', '`', 'code')}><Code size={15} /></button>
      <button className="toolbar-btn !p-1.5" title="Aufzählung" onClick={() => insertLine('- ')}><List size={15} /></button>
      <button className="toolbar-btn !p-1.5" title="Nummerierte Liste" onClick={() => insertLine('1. ')}><ListOrdered size={15} /></button>
      <button className="toolbar-btn !p-1.5" title="Trennlinie" onClick={() => updateContent(content + '\n\n---\n\n')}><Minus size={15} /></button>
      <button className="toolbar-btn !p-1.5" title="Aufgabe einfügen (- [ ] )" onClick={() => insertLine('- [ ] ')}><CheckSquare size={15} /></button>
      <button
        className="toolbar-btn !p-1.5"
        title="Wiki-Link einfügen ([[Notiz]])"
        onClick={() => {
          const ta = textareaRef.current
          if (!ta) return
          const pos = ta.selectionStart
          const newContent = content.slice(0, pos) + '[[' + content.slice(pos)
          updateContent(newContent)
          setTimeout(() => { ta.focus(); ta.setSelectionRange(pos + 2, pos + 2) }, 0)
        }}
      >
        <Link2 size={15} />
      </button>
      <div className="flex items-center gap-0.5 ml-1 border-l border-black/10 dark:border-white/10 pl-2">
        <button className={`toolbar-btn !px-1.5 !py-1 text-[11px] font-bold ${editorFont === 'sans' ? 'bg-black/10 dark:bg-white/15' : ''}`} title="Serifenlos" onClick={() => setEditorFont('sans')} style={{ fontFamily: 'system-ui,sans-serif' }}>Aa</button>
        <button className={`toolbar-btn !px-1.5 !py-1 text-[11px] italic ${editorFont === 'serif' ? 'bg-black/10 dark:bg-white/15' : ''}`} title="Serif" onClick={() => setEditorFont('serif')} style={{ fontFamily: 'Georgia,serif' }}>Aa</button>
        <button className={`toolbar-btn !px-1.5 !py-1 text-[11px] ${editorFont === 'mono' ? 'bg-black/10 dark:bg-white/15' : ''}`} title="Monospace" onClick={() => setEditorFont('mono')} style={{ fontFamily: 'monospace' }}>Aa</button>
      </div>
      <div className="flex-1" />
      <button className={`toolbar-btn !p-1.5 ${showTagInput ? 'bg-black/10 dark:bg-white/15' : ''}`} title="Labels" onClick={() => setShowTagInput(v => !v)}><Tag size={15} /></button>
      <button ref={paletteButtonRef} className="toolbar-btn !p-1.5" title="Farbe" onClick={handlePaletteClick}><Palette size={15} /></button>
      <button className="toolbar-btn !p-1.5" title={currentNote.archived ? 'Aus Archiv' : 'Archivieren'} onClick={() => { if (currentNote.id) onArchive(currentNote.id); setCurrentNote(n => ({ ...n, archived: !n.archived })) }}>
        {currentNote.archived ? <ArchiveRestore size={15} /> : <Archive size={15} />}
      </button>
      {currentNote.id && (
        <button className="toolbar-btn !p-1.5 hover:text-red-500" title="In Papierkorb" onClick={() => { onDelete(currentNote.id); onClose() }}><Trash2 size={15} /></button>
      )}
    </div>
  )

  const headerSection = (
    <div className="flex items-center gap-2 px-4 pt-3 pb-2 border-b border-black/5 dark:border-white/10 flex-shrink-0">
      <input
        type="text" placeholder="Titel"
        value={title} onChange={e => setTitle(e.target.value)}
        className="flex-1 bg-transparent outline-none text-base font-semibold text-gray-900 dark:text-gray-100 placeholder-gray-400"
      />
      <button className="toolbar-btn !p-1.5" title={currentNote.pinned ? 'Pinnadel entfernen' : 'Pinnadel'} onClick={() => { if (currentNote.id) onPin(currentNote.id); setCurrentNote(n => ({ ...n, pinned: !n.pinned })) }}>
        {currentNote.pinned ? <PinOff size={17} /> : <Pin size={17} />}
      </button>
      {mode === 'modal' && (
        <>
          <button className="toolbar-btn !p-1.5" onClick={() => setIsMaximized(v => !v)} title={isMaximized ? 'Verkleinern' : 'Maximieren'}>
            {isMaximized ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
          </button>
          <button className="toolbar-btn !p-1.5" onClick={handleClose} title="Schließen"><X size={17} /></button>
        </>
      )}
    </div>
  )

  // Extract local image references from content for edit-mode preview strip
  const localImages = useMemo(() => {
    const matches = [...content.matchAll(/!\[[^\]]*\]\(([^)]+)\)/g)]
    return matches
      .map(m => m[1].trim())
      .filter(src => !/^(https?:|data:|notes-asset:)/i.test(src))
      .filter((src, i, arr) => arr.indexOf(src) === i) // deduplicate
  }, [content])

  const editorSection = (
    <div className="flex flex-1 overflow-hidden" style={{ minHeight: 0 }}>
      {(viewMode === 'edit' || viewMode === 'split') && (
        <div className={`flex flex-col flex-1 ${viewMode === 'split' ? 'border-r border-black/10 dark:border-white/10' : ''}`}>
          <textarea
            ref={textareaRef}
            value={content}
            onChange={handleTextareaChange}
            onKeyDown={handleTextareaKeyDown}
            onPaste={handlePaste}
            placeholder="Notiz schreiben… (Markdown + [[Wiki-Links]] werden unterstützt)"
            className="editor-content flex-1 p-4 text-gray-800 dark:text-gray-200"
            style={fontStyles[editorFont]}
            spellCheck={false}
          />
          {/* Image preview strip — shows local images embedded in the note */}
          {imageBaseDir && localImages.length > 0 && (
            <div className="flex-shrink-0 border-t border-black/5 dark:border-white/10 px-3 py-2 flex gap-2 overflow-x-auto bg-gray-50 dark:bg-gray-900/50">
              {localImages.map(src => (
                <img
                  key={src}
                  src={localImageUrl(src, imageBaseDir)}
                  alt={src}
                  className="h-20 w-auto rounded-lg object-cover flex-shrink-0 border border-gray-200 dark:border-gray-700 cursor-pointer hover:opacity-90 transition-opacity"
                  title={src}
                  onClick={() => window.open(localImageUrl(src, imageBaseDir), '_blank')}
                  onError={e => { (e.target as HTMLImageElement).style.display = 'none' }}
                />
              ))}
            </div>
          )}
        </div>
      )}
      {(viewMode === 'preview' || viewMode === 'split') && (
        <div className="flex-1 overflow-y-auto p-4">
          {content
            ? <div
                className="markdown-preview text-gray-800 dark:text-gray-200"
                dangerouslySetInnerHTML={{
                  __html: allNotes
                    ? renderMarkdownWithTasks(content, allNotes, currentNote.id, imageBaseDir)
                    : renderMarkdown(content, imageBaseDir)
                }}
                onClick={handlePreviewClick}
              />
            : <p className="text-gray-400 dark:text-gray-500 text-sm italic">Noch keine Inhalte…</p>
          }
        </div>
      )}
    </div>
  )

  const tagSection = showTagInput && (
    <div className="flex items-center gap-1.5 px-4 py-2 border-b border-black/5 dark:border-white/10 flex-wrap flex-shrink-0">
      {tags.map(tag => (
        <span key={tag} className="tag-pill cursor-pointer" onClick={() => removeTag(tag)} title="Entfernen">{tag} ×</span>
      ))}
      <input
        type="text" placeholder="Label hinzufügen…"
        value={tagInput} onChange={e => setTagInput(e.target.value)}
        onKeyDown={e => {
          if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); addTag() }
          if (e.key === 'Backspace' && !tagInput && tags.length > 0) setTags(p => p.slice(0, -1))
        }}
        className="flex-1 bg-transparent outline-none text-sm text-gray-700 dark:text-gray-300 placeholder-gray-400 min-w-20"
      />
    </div>
  )

  // ─── Backlinks panel ──────────────────────────────────────────
  const backlinksSection = backlinks.length > 0 && (
    <div className="border-t border-black/5 dark:border-white/10 flex-shrink-0">
      <button
        onClick={() => setShowBacklinks(v => !v)}
        className="flex items-center gap-1.5 w-full px-4 py-1.5 text-xs text-gray-500 dark:text-gray-400 hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
      >
        {showBacklinks ? <ChevronDown size={11} /> : <ChevronRight size={11} />}
        <Link2 size={11} className="text-yellow-500" />
        <span className="font-medium text-gray-600 dark:text-gray-300">
          {backlinks.length} Backlink{backlinks.length !== 1 ? 's' : ''}
        </span>
      </button>
      {showBacklinks && (
        <div className="px-4 pb-2 flex flex-wrap gap-1.5">
          {backlinks.map(n => (
            <button
              key={n.id}
              onClick={() => onOpenNote?.(n)}
              className="text-xs bg-yellow-50 dark:bg-yellow-900/20 text-yellow-700 dark:text-yellow-300 border border-yellow-200 dark:border-yellow-800/50 rounded-md px-2 py-0.5 hover:bg-yellow-100 dark:hover:bg-yellow-900/40 transition-colors max-w-48 truncate"
              title={n.title || n.id}
            >
              ← {n.title || n.id}
            </button>
          ))}
        </div>
      )}
    </div>
  )

  // ─── Unlinked mentions panel ──────────────────────────────────
  const unlinkedSection = unlinkedMentions.length > 0 && (
    <div className="border-t border-black/5 dark:border-white/10 flex-shrink-0">
      <button
        onClick={() => setShowUnlinked(v => !v)}
        className="flex items-center gap-1.5 w-full px-4 py-1.5 text-xs text-gray-500 dark:text-gray-400 hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
      >
        {showUnlinked ? <ChevronDown size={11} /> : <ChevronRight size={11} />}
        <Link2Off size={11} className="text-blue-400" />
        <span className="font-medium text-gray-600 dark:text-gray-300">
          {unlinkedMentions.length} unverlinkte Erwähnung{unlinkedMentions.length !== 1 ? 'en' : ''}
        </span>
      </button>
      {showUnlinked && (
        <div className="px-4 pb-2 flex flex-wrap gap-1.5">
          {unlinkedMentions.map(n => (
            <div
              key={n.id}
              className="flex items-center text-xs bg-blue-50 dark:bg-blue-900/10 border border-blue-200 dark:border-blue-800/40 rounded-md overflow-hidden"
            >
              <span className="px-2 py-0.5 text-blue-700 dark:text-blue-300 max-w-36 truncate" title={n.title}>
                {n.title}
              </span>
              <button
                onClick={() => linkUnlinkedMention(n)}
                className="flex items-center gap-0.5 px-2 py-0.5 bg-blue-100 dark:bg-blue-900/30 hover:bg-blue-200 dark:hover:bg-blue-900/50 text-blue-600 dark:text-blue-400 transition-colors border-l border-blue-200 dark:border-blue-800/40"
                title="Als [[Link]] einfügen"
              >
                <Link2 size={10} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  )

  const footerSection = (
    <div className="flex items-center justify-between px-4 py-2 border-t border-black/5 dark:border-white/10 flex-shrink-0">
      {tags.length > 0 && !showTagInput ? (
        <div className="flex flex-wrap gap-1">{tags.map(tag => <span key={tag} className="tag-pill">{tag}</span>)}</div>
      ) : <div />}
      <div className="flex items-center gap-3">
        {onMove && folderTree && currentNote.id && (
          <div className="relative">
            <button
              className="text-xs text-gray-400 dark:text-gray-500 hover:text-gray-600 dark:hover:text-gray-300 flex items-center gap-1"
              title="Ordner wechseln"
              onClick={() => setShowFolderPicker(v => !v)}
            >
              <FolderOpen size={11} />
              <span>{currentNote.folder || 'Stammordner'}</span>
            </button>
            {showFolderPicker && (
              <div className="absolute bottom-full right-0 mb-1 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg shadow-xl py-1 z-50 min-w-40 max-h-48 overflow-y-auto">
                {allFolders.map(f => (
                  <button
                    key={f.path}
                    onClick={() => {
                      setShowFolderPicker(false)
                      if (onMove && currentNote.id) onMove(currentNote.id, f.path).then(() => setCurrentNote(n => ({ ...n, folder: f.path })))
                    }}
                    className={`w-full text-left flex items-center gap-2 px-3 py-1.5 text-xs hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors
                      ${f.path === currentNote.folder ? 'text-yellow-600 dark:text-yellow-400 font-medium' : 'text-gray-700 dark:text-gray-300'}`}
                  >
                    <Folder size={12} />
                    {f.name}
                    {f.path === currentNote.folder && <Check size={11} className="ml-auto" />}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {currentNote.filePath && (
          <div className="flex items-center gap-1">
            {isRenamingFile ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  const val = renameValue.trim()
                  if (val && val !== currentNote.id && onRenameNote) {
                    onRenameNote(currentNote.id, val)
                  }
                  setIsRenamingFile(false)
                }}
                className="flex items-center gap-1"
              >
                <input
                  autoFocus
                  value={renameValue}
                  onChange={e => setRenameValue(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Escape') setIsRenamingFile(false) }}
                  onBlur={() => setIsRenamingFile(false)}
                  className="text-xs bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-400 rounded px-1 py-0 outline-none w-32"
                  placeholder="Dateiname"
                />
                <span className="text-xs text-gray-400">.md</span>
              </form>
            ) : (
              <button
                className="text-xs text-gray-400 dark:text-gray-500 hover:text-gray-600 dark:hover:text-gray-300 flex items-center gap-1 group/fn"
                title={currentNote.filePath}
                onClick={() => api.shell.openPath(currentNote.filePath)}
              >
                <span className="max-w-xs truncate">{currentNote.id}.md</span>
                {onRenameNote && (
                  <Pencil
                    size={10}
                    className="opacity-0 group-hover/fn:opacity-60 flex-shrink-0 ml-0.5"
                    onClick={(e) => {
                      e.stopPropagation()
                      setRenameValue(currentNote.id)
                      setIsRenamingFile(true)
                    }}
                  />
                )}
              </button>
            )}
          </div>
        )}
        <span className="text-xs text-gray-400 dark:text-gray-500">Gespeichert</span>
      </div>
    </div>
  )

  // ─── Portals ──────────────────────────────────────────────────
  const colorPickerPortal = showColorPicker && colorPickerPos
    ? ReactDOM.createPortal(
        <div
          ref={colorPickerRef}
          className="fixed z-[9999] animate-fade-in"
          style={{ top: colorPickerPos.top, right: colorPickerPos.right }}
        >
          <ColorPicker current={color} isDark={isDark} onChange={handleColorChange} />
        </div>,
        document.body
      )
    : null

  const wikiDropdownPortal = wikiSuggestions.length > 0 && wikiDropdownPos
    ? ReactDOM.createPortal(
        <div
          ref={wikiDropdownRef}
          className="fixed z-[9999] bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl shadow-2xl py-1 min-w-52 max-w-80"
          style={{ left: wikiDropdownPos.x, top: wikiDropdownPos.y }}
        >
          <div className="px-3 py-1 text-[10px] text-gray-400 dark:text-gray-500 font-semibold uppercase tracking-wider flex items-center gap-1.5">
            <Link2 size={10} />
            Notiz verlinken
          </div>
          {wikiSuggestions.map((n, i) => (
            <button
              key={n.id}
              onMouseDown={(e) => { e.preventDefault(); insertWikiLink(n) }}
              className={`w-full text-left flex items-center gap-2 px-3 py-2 text-sm transition-colors
                ${i === wikiSuggestionIndex
                  ? 'bg-yellow-50 dark:bg-yellow-900/30 text-yellow-800 dark:text-yellow-200'
                  : 'text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800'
                }`}
            >
              <span className="font-medium truncate flex-1">{n.title || n.id}</span>
              {n.folder && <span className="text-xs text-gray-400 dark:text-gray-500 flex-shrink-0">{n.folder.split('/').pop()}</span>}
            </button>
          ))}
          <div className="px-3 py-1 text-[10px] text-gray-400 dark:text-gray-600 border-t border-gray-100 dark:border-gray-800 mt-0.5">
            ↑↓ navigieren · Enter einfügen · Esc schließen
          </div>
        </div>,
        document.body
      )
    : null

  const dateACPortal = showDateAC && acDropdownPos
    ? ReactDOM.createPortal(
        <div
          ref={acDropdownRef}
          className="fixed z-[9999] bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl shadow-2xl py-2 min-w-56"
          style={{ left: acDropdownPos.x, top: acDropdownPos.y }}
        >
          <div className="px-3 py-1 text-[10px] text-gray-400 dark:text-gray-500 font-semibold uppercase tracking-wider">
            Fälligkeitsdatum
          </div>
          {[
            { label: 'Heute', value: getTodayISO() },
            { label: 'Morgen', value: getTomorrowISO() },
            { label: 'In 7 Tagen', value: getInDaysISO(7) },
          ].map(({ label, value }) => (
            <button
              key={value}
              onMouseDown={(e) => { e.preventDefault(); insertDateAC(value) }}
              className="w-full text-left flex items-center gap-2 px-3 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
            >
              <CalendarDays size={13} className="text-gray-400 flex-shrink-0" />
              <span>{label}</span>
              <span className="ml-auto text-xs text-gray-400 dark:text-gray-500">{value}</span>
            </button>
          ))}
          <div className="px-3 pt-1.5 pb-1 border-t border-gray-100 dark:border-gray-800 mt-1">
            <input
              type="date"
              className="w-full text-xs bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg px-2 py-1 outline-none text-gray-700 dark:text-gray-300"
              onMouseDown={e => e.stopPropagation()}
              onChange={e => { if (e.target.value) insertDateAC(e.target.value) }}
            />
          </div>
        </div>,
        document.body
      )
    : null

  const prioACPortal = showPrioAC && acDropdownPos
    ? ReactDOM.createPortal(
        <div
          ref={acDropdownRef}
          className="fixed z-[9999] bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl shadow-2xl py-2 min-w-40"
          style={{ left: acDropdownPos.x, top: acDropdownPos.y }}
        >
          <div className="px-3 py-1 text-[10px] text-gray-400 dark:text-gray-500 font-semibold uppercase tracking-wider">
            Priorität
          </div>
          {[
            { label: 'Hoch', value: 'high', color: 'text-red-500' },
            { label: 'Mittel', value: 'medium', color: 'text-yellow-500' },
            { label: 'Niedrig', value: 'low', color: 'text-green-500' },
          ].map(({ label, value, color }) => (
            <button
              key={value}
              onMouseDown={(e) => { e.preventDefault(); insertPrioAC(value) }}
              className="w-full text-left flex items-center gap-2 px-3 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
            >
              <span className={color}>●</span>
              <span>{label}</span>
            </button>
          ))}
        </div>,
        document.body
      )
    : null

  // ─── Inline mode ──────────────────────────────────────────────
  if (mode === 'inline') {
    return (
      <>
        <div
          className="flex flex-col h-full"
          style={
            color !== 'default'
              ? { backgroundColor: isDark ? colorOpt.darkBg : colorOpt.bg }
              : undefined
          }
        >
          {headerSection}
          {toolbarSection}
          {tagSection}
          {editorSection}
          {backlinksSection}
          {unlinkedSection}
          {footerSection}
        </div>
        {colorPickerPortal}
        {wikiDropdownPortal}
        {dateACPortal}
        {prioACPortal}
      </>
    )
  }

  // ─── Modal mode ───────────────────────────────────────────────
  return (
    <>
      <div
        className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 dark:bg-black/60 backdrop-blur-sm animate-fade-in"
        onClick={e => e.target === e.currentTarget && handleClose()}
      >
        <div
          className={`relative flex flex-col rounded-2xl shadow-2xl overflow-hidden animate-slide-up border
            ${isMaximized ? 'w-screen h-screen !rounded-none' : ''}`}
          style={{
            backgroundColor: bgColor,
            borderColor,
            ...(isMaximized
              ? { width: '100vw', height: '100vh' }
              : { width: modalSize.width, height: modalSize.height, maxWidth: '96vw', maxHeight: '96vh' }
            ),
          }}
        >
          {headerSection}
          {toolbarSection}
          {tagSection}
          {editorSection}
          {backlinksSection}
          {unlinkedSection}
          {footerSection}

          {!isMaximized && (
            <div
              className="absolute bottom-0 right-0 w-5 h-5 cursor-nwse-resize z-10 opacity-30 hover:opacity-70 transition-opacity"
              onMouseDown={handleResizeMouseDown}
              title="Größe anpassen"
            >
              <svg viewBox="0 0 16 16" className="w-4 h-4 absolute bottom-1 right-1 text-gray-500">
                <path d="M13 13H9L13 9V13ZM13 9H11L13 7V9Z" fill="currentColor"/>
              </svg>
            </div>
          )}
        </div>
      </div>
      {colorPickerPortal}
      {wikiDropdownPortal}
      {dateACPortal}
      {prioACPortal}
    </>
  )
}

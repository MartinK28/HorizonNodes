import { useState, useMemo, useRef, useEffect } from 'react'
import { CheckSquare, AlertCircle, Calendar, Clock, Inbox, Plus, Pencil, X, Check, ChevronDown } from 'lucide-react'
import { Note, Task, ProjectInfo } from '../types'
import { aggregateTasks, getDueDateStatus, formatDueDate } from '../utils/tasks'

type FilterStatus = 'all' | 'open' | 'today' | 'upcoming' | 'overdue' | 'done'
type GroupBy = 'none' | 'note' | 'priority' | 'date' | 'project'
type Priority = 'high' | 'medium' | 'low' | 'none'

interface TasksViewProps {
  notes: Note[]
  isDark: boolean
  projects?: ProjectInfo[]
  onNoteOpen: (note: Note) => void
  onTaskToggle: (noteId: string, lineIndex: number) => void
  onTaskUpdate: (noteId: string, lineIndex: number, newRawText: string) => void
  onQuickAdd: (text: string) => void
  inboxNoteId: string
}

const PRIORITY_ORDER: Record<Priority, number> = { high: 0, medium: 1, low: 2, none: 3 }
const PRIORITY_LABELS: Record<Priority, string> = { high: 'Hoch', medium: 'Mittel', low: 'Niedrig', none: 'Keine' }
const PRIORITY_COLORS: Record<Priority, string> = {
  high: 'text-red-500', medium: 'text-amber-500', low: 'text-green-500', none: 'text-gray-400',
}

/** Build the raw task text from components */
function buildTaskText(displayText: string, dueDate: string, priority: Priority): string {
  let raw = displayText.trim()
  if (priority !== 'none') raw += ` !${priority}`
  if (dueDate) raw += ` @${dueDate}`
  return raw
}

export default function TasksView({
  notes,
  projects = [],
  onNoteOpen,
  onTaskToggle,
  onTaskUpdate,
  onQuickAdd,
  inboxNoteId,
}: TasksViewProps) {
  const [filter, setFilter] = useState<FilterStatus>('open')
  const [groupBy, setGroupBy] = useState<GroupBy>('none')
  const [showDone, setShowDone] = useState(false)

  // Quick-add state
  const [quickText, setQuickText] = useState('')
  const [quickDate, setQuickDate] = useState('')
  const [quickPriority, setQuickPriority] = useState<Priority>('none')
  const [showQuickDatePicker, setShowQuickDatePicker] = useState(false)
  const quickDateRef = useRef<HTMLDivElement>(null)

  // Close date picker on outside click
  useEffect(() => {
    if (!showQuickDatePicker) return
    const handler = (e: MouseEvent) => {
      if (quickDateRef.current && !quickDateRef.current.contains(e.target as Node)) {
        setShowQuickDatePicker(false)
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [showQuickDatePicker])

  const allTasks = useMemo(() => aggregateTasks(notes), [notes])

  const filteredTasks = useMemo(() => {
    let tasks = allTasks
    if (filter === 'open') tasks = tasks.filter(t => !t.checked)
    else if (filter === 'done') tasks = tasks.filter(t => t.checked)
    else if (filter === 'today') tasks = tasks.filter(t => !t.checked && getDueDateStatus(t.dueDate) === 'today')
    else if (filter === 'upcoming') tasks = tasks.filter(t => !t.checked && getDueDateStatus(t.dueDate) === 'upcoming')
    else if (filter === 'overdue') tasks = tasks.filter(t => !t.checked && getDueDateStatus(t.dueDate) === 'overdue')
    else if (filter === 'all' && !showDone) tasks = tasks.filter(t => !t.checked)

    return tasks.sort((a, b) => {
      if (a.checked !== b.checked) return a.checked ? 1 : -1
      const pa = PRIORITY_ORDER[a.priority], pb = PRIORITY_ORDER[b.priority]
      if (pa !== pb) return pa - pb
      if (a.dueDate && b.dueDate) return a.dueDate.localeCompare(b.dueDate)
      if (a.dueDate) return -1
      if (b.dueDate) return 1
      return a.noteTitle.localeCompare(b.noteTitle)
    })
  }, [allTasks, filter, showDone])

  const grouped = useMemo(() => {
    if (groupBy === 'none') return [{ key: '', label: '', tasks: filteredTasks }]
    const map = new Map<string, Task[]>()
    for (const t of filteredTasks) {
      let key: string
      if (groupBy === 'note') {
        key = t.noteId
      } else if (groupBy === 'priority') {
        key = t.priority
      } else if (groupBy === 'date') {
        const s = getDueDateStatus(t.dueDate); key = s === 'none' ? 'no-date' : s
      } else {
        // project grouping
        const proj = projects.find(p =>
          p.folderPath !== '' && (t.noteFolder === p.folderPath || t.noteFolder.startsWith(p.folderPath + '/'))
        )
        key = proj ? proj.folderPath : '__no-project__'
      }
      if (!map.has(key)) map.set(key, [])
      map.get(key)!.push(t)
    }
    const groups: { key: string; label: string; tasks: Task[] }[] = []
    if (groupBy === 'priority') {
      for (const p of ['high', 'medium', 'low', 'none'] as Priority[]) {
        if (map.has(p)) groups.push({ key: p, label: PRIORITY_LABELS[p], tasks: map.get(p)! })
      }
    } else if (groupBy === 'date') {
      const labels: Record<string, string> = { overdue: 'Überfällig', today: 'Heute', upcoming: 'Demnächst', 'no-date': 'Kein Datum' }
      for (const k of ['overdue', 'today', 'upcoming', 'no-date']) {
        if (map.has(k)) groups.push({ key: k, label: labels[k], tasks: map.get(k)! })
      }
    } else if (groupBy === 'project') {
      for (const [key, tasks] of map) {
        if (key === '__no-project__') continue
        const proj = projects.find(p => p.folderPath === key)
        groups.push({ key, label: proj?.config.title || proj?.folderName || key, tasks })
      }
      groups.sort((a, b) => a.label.localeCompare(b.label))
      if (map.has('__no-project__')) {
        groups.push({ key: '__no-project__', label: 'Kein Projekt', tasks: map.get('__no-project__')! })
      }
    } else {
      for (const [key, tasks] of map) {
        groups.push({ key, label: tasks[0]?.noteTitle ?? key, tasks })
      }
      groups.sort((a, b) => a.label.localeCompare(b.label))
    }
    return groups
  }, [filteredTasks, groupBy, projects])

  const counts = useMemo(() => ({
    all: allTasks.length,
    open: allTasks.filter(t => !t.checked).length,
    today: allTasks.filter(t => !t.checked && getDueDateStatus(t.dueDate) === 'today').length,
    upcoming: allTasks.filter(t => !t.checked && getDueDateStatus(t.dueDate) === 'upcoming').length,
    overdue: allTasks.filter(t => !t.checked && getDueDateStatus(t.dueDate) === 'overdue').length,
    done: allTasks.filter(t => t.checked).length,
  }), [allTasks])

  const handleQuickAdd = () => {
    const text = quickText.trim()
    if (!text) return
    const raw = buildTaskText(text, quickDate, quickPriority)
    onQuickAdd(raw)
    setQuickText('')
    setQuickDate('')
    setQuickPriority('none')
  }

  const inboxNote = notes.find(n => n.id === inboxNoteId)

  const filterTabs: { key: FilterStatus; label: string; count: number }[] = [
    { key: 'open', label: 'Offen', count: counts.open },
    { key: 'today', label: 'Heute', count: counts.today },
    { key: 'overdue', label: 'Überfällig', count: counts.overdue },
    { key: 'upcoming', label: 'Demnächst', count: counts.upcoming },
    { key: 'done', label: 'Erledigt', count: counts.done },
    { key: 'all', label: 'Alle', count: counts.all },
  ]

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* Top bar */}
      <div className="flex items-center justify-between px-6 py-3 border-b border-gray-100 dark:border-gray-800 flex-shrink-0">
        <div className="flex items-center gap-2">
          <CheckSquare size={16} className="text-yellow-500" />
          <span className="font-semibold text-sm text-gray-800 dark:text-gray-100">Aufgaben</span>
          <span className="text-xs text-gray-400 ml-1">{counts.open} offen</span>
        </div>
        <div className="flex items-center gap-2">
          <label className="text-xs text-gray-500 dark:text-gray-400">Gruppieren:</label>
          <select
            value={groupBy}
            onChange={e => setGroupBy(e.target.value as GroupBy)}
            className="text-xs bg-gray-100 dark:bg-gray-800 border-0 rounded-md px-2 py-1 text-gray-700 dark:text-gray-300 outline-none cursor-pointer"
          >
            <option value="none">Keine</option>
            <option value="priority">Priorität</option>
            <option value="date">Datum</option>
            <option value="note">Notiz</option>
            <option value="project">Projekt</option>
          </select>
          {filter === 'all' && (
            <button
              onClick={() => setShowDone(v => !v)}
              className={`text-xs px-2 py-1 rounded-md transition-colors ${showDone ? 'bg-yellow-100 dark:bg-yellow-900/30 text-yellow-700 dark:text-yellow-300' : 'text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800'}`}
            >
              Erledigte {showDone ? 'ausblenden' : 'anzeigen'}
            </button>
          )}
        </div>
      </div>

      {/* Filter tabs */}
      <div className="flex gap-1 px-6 py-2 border-b border-gray-100 dark:border-gray-800 flex-shrink-0 overflow-x-auto">
        {filterTabs.map(tab => (
          <button
            key={tab.key}
            onClick={() => setFilter(tab.key)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-colors ${
              filter === tab.key
                ? 'bg-yellow-400 text-gray-900'
                : 'text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800'
            }`}
          >
            {tab.label}
            {tab.count > 0 && (
              <span className={`text-[10px] px-1 rounded-full ${
                filter === tab.key
                  ? 'bg-gray-900/20 text-gray-900'
                  : tab.key === 'overdue'
                    ? 'bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400'
                    : 'bg-gray-200 dark:bg-gray-700 text-gray-600 dark:text-gray-300'
              }`}>
                {tab.count}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Quick add */}
      <div className="px-6 py-3 border-b border-gray-100 dark:border-gray-800 flex-shrink-0">
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-2 px-3 py-2 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl">
            <Inbox size={14} className="text-gray-400 flex-shrink-0" />
            <input
              type="text"
              placeholder={`Neue Aufgabe${inboxNote ? ` in „${inboxNote.title || inboxNoteId}"` : ''}…`}
              value={quickText}
              onChange={e => setQuickText(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); handleQuickAdd() } }}
              className="flex-1 bg-transparent outline-none text-sm text-gray-700 dark:text-gray-300 placeholder-gray-400 min-w-0"
            />
            <button
              onClick={handleQuickAdd}
              disabled={!quickText.trim()}
              className="flex items-center gap-1 px-2 py-1 bg-yellow-400 hover:bg-yellow-500 disabled:opacity-40 disabled:cursor-not-allowed text-gray-900 rounded-lg text-xs font-medium transition-colors flex-shrink-0"
            >
              <Plus size={12} />
              Hinzufügen
            </button>
          </div>

          {/* Quick-add options row: date + priority */}
          <div className="flex items-center gap-2 px-1">
            {/* Date picker */}
            <div className="relative" ref={quickDateRef}>
              <button
                onClick={() => setShowQuickDatePicker(v => !v)}
                className={`flex items-center gap-1.5 px-2 py-1 rounded-lg text-xs transition-colors ${
                  quickDate
                    ? 'bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300'
                    : 'text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800'
                }`}
              >
                <Calendar size={12} />
                {quickDate ? quickDate : 'Datum'}
                {quickDate && (
                  <span
                    className="ml-0.5 hover:text-red-500"
                    onClick={(e) => { e.stopPropagation(); setQuickDate('') }}
                  >×</span>
                )}
              </button>
              {showQuickDatePicker && (
                <div className="absolute top-full left-0 mt-1 z-50 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl shadow-xl p-3 animate-fade-in">
                  <div className="flex flex-col gap-2">
                    <input
                      type="date"
                      value={quickDate}
                      onChange={e => { setQuickDate(e.target.value); setShowQuickDatePicker(false) }}
                      className="text-xs px-2 py-1 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg outline-none text-gray-700 dark:text-gray-300"
                    />
                    {/* Quick shortcuts */}
                    <div className="flex gap-1">
                      {[
                        { label: 'Heute', days: 0 },
                        { label: 'Morgen', days: 1 },
                        { label: '+7 Tage', days: 7 },
                      ].map(({ label, days }) => {
                        const d = new Date()
                        d.setDate(d.getDate() + days)
                        const iso = d.toISOString().slice(0, 10)
                        return (
                          <button
                            key={label}
                            onClick={() => { setQuickDate(iso); setShowQuickDatePicker(false) }}
                            className="flex-1 text-[10px] px-1.5 py-1 bg-gray-100 dark:bg-gray-800 hover:bg-yellow-100 dark:hover:bg-yellow-900/30 text-gray-600 dark:text-gray-400 rounded-md transition-colors whitespace-nowrap"
                          >
                            {label}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Priority selector */}
            <div className="flex items-center gap-0.5">
              {(['high', 'medium', 'low'] as Priority[]).map(p => (
                <button
                  key={p}
                  onClick={() => setQuickPriority(quickPriority === p ? 'none' : p)}
                  title={PRIORITY_LABELS[p]}
                  className={`text-xs px-2 py-1 rounded-lg transition-colors ${
                    quickPriority === p
                      ? 'bg-gray-200 dark:bg-gray-700 font-medium'
                      : 'hover:bg-gray-100 dark:hover:bg-gray-800'
                  } ${PRIORITY_COLORS[p]}`}
                >
                  ● {PRIORITY_LABELS[p]}
                </button>
              ))}
            </div>

            {(quickDate || quickPriority !== 'none') && (
              <span className="text-[10px] text-gray-400 ml-auto">
                {buildTaskText('…', quickDate, quickPriority).replace('…', '')}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Task list */}
      <div className="flex-1 overflow-y-auto">
        {filteredTasks.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center p-12 text-gray-400 dark:text-gray-600">
            <CheckSquare size={40} className="mb-3 opacity-30" />
            <p className="font-medium text-sm">Keine Aufgaben</p>
            <p className="text-xs mt-1 opacity-70">
              {filter === 'open' ? 'Alle erledigt!' : 'Keine Aufgaben in dieser Ansicht.'}
            </p>
          </div>
        ) : (
          <div className="px-6 py-3 space-y-6">
            {grouped.map(group => (
              <div key={group.key}>
                {group.label && (
                  <div className="flex items-center gap-2 mb-2">
                    {groupBy === 'date' && group.key === 'overdue' && <AlertCircle size={13} className="text-red-500" />}
                    {groupBy === 'date' && group.key === 'today' && <Clock size={13} className="text-amber-500" />}
                    {groupBy === 'date' && group.key === 'upcoming' && <Calendar size={13} className="text-blue-500" />}
                    {groupBy === 'priority' && <span className={`text-xs ${PRIORITY_COLORS[group.key as Priority]}`}>●</span>}
                    <span className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                      {group.label}
                    </span>
                    <span className="text-xs text-gray-400">{group.tasks.length}</span>
                  </div>
                )}
                <div className="space-y-0.5">
                  {group.tasks.map(task => (
                    <TaskRow
                      key={task.id}
                      task={task}
                      notes={notes}
                      onToggle={() => onTaskToggle(task.noteId, task.lineIndex)}
                      onUpdate={(newRawText) => onTaskUpdate(task.noteId, task.lineIndex, newRawText)}
                      onNoteOpen={() => {
                        const n = notes.find(note => note.id === task.noteId)
                        if (n) onNoteOpen(n)
                      }}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

interface TaskRowProps {
  task: Task
  notes: Note[]
  onToggle: () => void
  onUpdate: (newRawText: string) => void
  onNoteOpen: () => void
}

function TaskRow({ task, onToggle, onUpdate, onNoteOpen }: TaskRowProps) {
  const [editing, setEditing] = useState(false)
  const [editText, setEditText] = useState(task.displayText)
  const [editDate, setEditDate] = useState(task.dueDate?.slice(0, 10) ?? '')
  const [editPriority, setEditPriority] = useState<Priority>(task.priority)
  const [showDatePicker, setShowDatePicker] = useState(false)
  const datePickerRef = useRef<HTMLDivElement>(null)
  const editInputRef = useRef<HTMLInputElement>(null)

  // Close date picker on outside click
  useEffect(() => {
    if (!showDatePicker) return
    const handler = (e: MouseEvent) => {
      if (datePickerRef.current && !datePickerRef.current.contains(e.target as Node)) {
        setShowDatePicker(false)
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [showDatePicker])

  // Keep edit state in sync when task changes externally
  useEffect(() => {
    if (!editing) {
      setEditText(task.displayText)
      setEditDate(task.dueDate?.slice(0, 10) ?? '')
      setEditPriority(task.priority)
    }
  }, [task.displayText, task.dueDate, task.priority, editing])

  const startEdit = () => {
    setEditText(task.displayText)
    setEditDate(task.dueDate?.slice(0, 10) ?? '')
    setEditPriority(task.priority)
    setEditing(true)
    setTimeout(() => editInputRef.current?.focus(), 0)
  }

  const saveEdit = () => {
    const text = editText.trim()
    if (text) onUpdate(buildTaskText(text, editDate, editPriority))
    setEditing(false)
    setShowDatePicker(false)
  }

  const cancelEdit = () => {
    setEditing(false)
    setShowDatePicker(false)
  }

  const dueDateStatus = getDueDateStatus(task.dueDate)
  const dueBadgeClass = {
    overdue: 'due-badge overdue',
    today: 'due-badge today',
    upcoming: 'due-badge upcoming',
    none: '',
  }[dueDateStatus]

  if (editing) {
    return (
      <div className="flex flex-col gap-2 px-3 py-2 rounded-lg bg-gray-50 dark:bg-gray-900/60 border border-gray-200 dark:border-gray-700">
        {/* Text input */}
        <input
          ref={editInputRef}
          value={editText}
          onChange={e => setEditText(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter') { e.preventDefault(); saveEdit() }
            if (e.key === 'Escape') cancelEdit()
          }}
          className="w-full bg-transparent outline-none text-sm text-gray-800 dark:text-gray-200"
        />

        {/* Date + Priority + actions */}
        <div className="flex items-center gap-2 flex-wrap">
          {/* Date picker */}
          <div className="relative" ref={datePickerRef}>
            <button
              onClick={() => setShowDatePicker(v => !v)}
              className={`flex items-center gap-1 text-xs px-2 py-0.5 rounded-md transition-colors ${
                editDate
                  ? 'bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300'
                  : 'bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-700'
              }`}
            >
              <Calendar size={11} />
              {editDate || 'Datum'}
              {editDate && (
                <span
                  className="ml-0.5 hover:text-red-500"
                  onClick={(e) => { e.stopPropagation(); setEditDate('') }}
                >×</span>
              )}
              <ChevronDown size={10} />
            </button>
            {showDatePicker && (
              <div className="absolute bottom-full left-0 mb-1 z-50 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl shadow-xl p-3 animate-fade-in">
                <input
                  type="date"
                  value={editDate}
                  onChange={e => { setEditDate(e.target.value); setShowDatePicker(false) }}
                  className="text-xs px-2 py-1 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg outline-none text-gray-700 dark:text-gray-300 mb-2 block"
                />
                <div className="flex gap-1">
                  {[
                    { label: 'Heute', days: 0 },
                    { label: 'Morgen', days: 1 },
                    { label: '+7 Tage', days: 7 },
                  ].map(({ label, days }) => {
                    const d = new Date()
                    d.setDate(d.getDate() + days)
                    const iso = d.toISOString().slice(0, 10)
                    return (
                      <button
                        key={label}
                        onClick={() => { setEditDate(iso); setShowDatePicker(false) }}
                        className="flex-1 text-[10px] px-1.5 py-1 bg-gray-100 dark:bg-gray-800 hover:bg-yellow-100 dark:hover:bg-yellow-900/30 text-gray-600 dark:text-gray-400 rounded-md transition-colors whitespace-nowrap"
                      >
                        {label}
                      </button>
                    )
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Priority buttons */}
          <div className="flex items-center gap-0.5">
            {(['none', 'high', 'medium', 'low'] as Priority[]).map(p => (
              <button
                key={p}
                onClick={() => setEditPriority(p)}
                title={PRIORITY_LABELS[p]}
                className={`text-xs px-1.5 py-0.5 rounded transition-colors ${
                  editPriority === p
                    ? 'bg-gray-200 dark:bg-gray-700 font-medium'
                    : 'hover:bg-gray-100 dark:hover:bg-gray-800'
                } ${p === 'none' ? 'text-gray-400' : PRIORITY_COLORS[p]}`}
              >
                {p === 'none' ? '—' : '●'}
              </button>
            ))}
            {editPriority !== 'none' && (
              <span className={`text-[10px] ml-0.5 ${PRIORITY_COLORS[editPriority]}`}>
                {PRIORITY_LABELS[editPriority]}
              </span>
            )}
          </div>

          <div className="flex-1" />

          {/* Save / Cancel */}
          <button onClick={saveEdit} className="flex items-center gap-1 text-xs px-2 py-0.5 bg-yellow-400 hover:bg-yellow-500 text-gray-900 rounded-md transition-colors">
            <Check size={11} /> Speichern
          </button>
          <button onClick={cancelEdit} className="text-xs px-1.5 py-0.5 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 rounded-md hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors">
            <X size={11} />
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className={`flex items-center gap-3 px-3 py-2 rounded-lg transition-colors group ${
      task.checked ? 'opacity-50' : 'hover:bg-gray-50 dark:hover:bg-gray-900/60'
    }`}>
      {/* Checkbox */}
      <button
        onClick={onToggle}
        className="flex-shrink-0 w-4 h-4 flex items-center justify-center rounded border-2 transition-colors"
        style={{
          background: task.checked ? '#f59e0b' : undefined,
          borderColor: task.checked ? '#f59e0b' : undefined,
        }}
        title={task.checked ? 'Als unerledigt markieren' : 'Als erledigt markieren'}
      >
        {task.checked && (
          <svg viewBox="0 0 10 8" className="w-2.5 h-2.5 fill-none">
            <path d="M1 4l3 3 5-6" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
        )}
      </button>

      {/* Priority dot */}
      {task.priority !== 'none' && (
        <span className={`priority-dot priority-${task.priority} flex-shrink-0`} title={PRIORITY_LABELS[task.priority]}>●</span>
      )}

      {/* Task text — click to edit */}
      <span
        className={`flex-1 text-sm text-gray-700 dark:text-gray-300 min-w-0 truncate cursor-text ${task.checked ? 'line-through opacity-60' : ''}`}
        onClick={startEdit}
        title="Klicken zum Bearbeiten"
      >
        {task.displayText}
      </span>

      {/* Due date badge */}
      {task.dueDate && dueBadgeClass && (
        <button
          onClick={startEdit}
          className={`${dueBadgeClass} cursor-pointer hover:opacity-80 transition-opacity`}
          title="Datum bearbeiten"
        >
          {formatDueDate(task.dueDate)}
        </button>
      )}

      {/* Edit button (visible on hover) */}
      <button
        onClick={startEdit}
        className="flex-shrink-0 opacity-0 group-hover:opacity-60 hover:!opacity-100 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-all"
        title="Bearbeiten"
      >
        <Pencil size={12} />
      </button>

      {/* Note badge */}
      <button
        onClick={onNoteOpen}
        className="flex-shrink-0 text-[10px] px-2 py-0.5 bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400 rounded-full hover:bg-yellow-100 dark:hover:bg-yellow-900/30 hover:text-yellow-700 dark:hover:text-yellow-300 transition-colors max-w-32 truncate"
        title={`In „${task.noteTitle}" öffnen`}
      >
        {task.noteTitle || task.noteId}
      </button>
    </div>
  )
}

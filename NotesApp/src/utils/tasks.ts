import { Note, Task } from '../types'

const TASK_RE = /^(\s*)- \[([ xX])\] (.+)$/gm
const DUE_RE = /@(\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2})?)/
const PRIORITY_RE = /!(high|medium|low)\b/i

export function parseDueDate(text: string): string | undefined {
  const m = DUE_RE.exec(text)
  return m ? m[1] : undefined
}

export function parsePriority(text: string): Task['priority'] {
  const m = PRIORITY_RE.exec(text)
  if (!m) return 'none'
  return m[1].toLowerCase() as Task['priority']
}

export function stripMarkers(text: string): string {
  return text
    .replace(DUE_RE, '')
    .replace(PRIORITY_RE, '')
    .replace(/\s{2,}/g, ' ')
    .trim()
}

export function parseTasksFromNote(note: Note): Task[] {
  const tasks: Task[] = []
  let lineIndex = 0
  const lines = note.content.split('\n')

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const m = /^(\s*)- \[([ xX])\] (.+)$/.exec(line)
    if (m) {
      const rawText = m[3].trim()
      tasks.push({
        id: `${note.id}::${i}`,
        noteId: note.id,
        noteTitle: note.title || note.id,
        noteFolder: note.folder,
        text: rawText,
        displayText: stripMarkers(rawText),
        checked: m[2].toLowerCase() === 'x',
        dueDate: parseDueDate(rawText),
        priority: parsePriority(rawText),
        lineIndex: i,
      })
    }
    lineIndex++
  }
  void lineIndex // suppress unused warning
  return tasks
}

export function aggregateTasks(notes: Note[]): Task[] {
  return notes
    .filter(n => !n.trashed)
    .flatMap(n => parseTasksFromNote(n))
}

/** Toggle `- [ ]` ↔ `- [x]` on the given line index */
export function toggleTaskInContent(content: string, lineIndex: number): string {
  const lines = content.split('\n')
  if (lineIndex < 0 || lineIndex >= lines.length) return content
  const line = lines[lineIndex]
  if (/^(\s*)- \[ \]/.test(line)) {
    lines[lineIndex] = line.replace(/^(\s*)- \[ \]/, '$1- [x]')
  } else if (/^(\s*)- \[[xX]\]/.test(line)) {
    lines[lineIndex] = line.replace(/^(\s*)- \[[xX]\]/, '$1- [ ]')
  }
  return lines.join('\n')
}

export function getTodayISO(): string {
  return new Date().toISOString().slice(0, 10)
}

export function getDueDateStatus(dueDate?: string): 'overdue' | 'today' | 'upcoming' | 'none' {
  if (!dueDate) return 'none'
  const today = getTodayISO()
  const d = dueDate.slice(0, 10)
  if (d < today) return 'overdue'
  if (d === today) return 'today'
  return 'upcoming'
}

export function formatDueDate(dueDate: string): string {
  try {
    const d = dueDate.slice(0, 10)
    const today = getTodayISO()
    if (d === today) return 'Heute'
    const tomorrow = new Date()
    tomorrow.setDate(tomorrow.getDate() + 1)
    if (d === tomorrow.toISOString().slice(0, 10)) return 'Morgen'
    const date = new Date(d + 'T12:00:00')
    return date.toLocaleDateString('de-DE', { day: '2-digit', month: 'short' })
  } catch {
    return dueDate.slice(0, 10)
  }
}

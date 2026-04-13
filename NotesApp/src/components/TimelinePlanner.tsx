import { useState, useRef, useCallback } from 'react'
import { Plus, Trash2, X, Check, FileText } from 'lucide-react'
import { TimelineItem, Note, ProjectConfig } from '../types'

interface TimelinePlannerProps {
  config: ProjectConfig
  projectNotes: Note[]
  isDark: boolean
  onConfigSave: (config: ProjectConfig) => Promise<void>
  onNoteOpen?: (note: Note) => void
}

type ZoomLevel = 'all' | '6months' | '3months' | 'year' | 'week' | 'custom'

const ITEM_COLORS = ['#f59e0b', '#3b82f6', '#10b981', '#ef4444', '#8b5cf6', '#ec4899', '#06b6d4', '#84cc16']

function genId() {
  return Math.random().toString(36).slice(2, 10)
}

function parseDate(s: string): Date {
  return new Date(s + 'T12:00:00')
}

function toISO(d: Date): string {
  return d.toISOString().slice(0, 10)
}

function formatLabel(d: Date): string {
  try {
    return d.toLocaleDateString('de-DE', { day: '2-digit', month: 'short' })
  } catch {
    return toISO(d)
  }
}

interface ItemFormState {
  id?: string
  title: string
  date: string
  endDate: string
  type: TimelineItem['type']
  color: string
  description: string
  noteId: string
}

function defaultForm(): ItemFormState {
  return { title: '', date: toISO(new Date()), endDate: '', type: 'milestone', color: ITEM_COLORS[0], description: '', noteId: '' }
}

export default function TimelinePlanner({
  config,
  projectNotes,
  isDark,
  onConfigSave,
  onNoteOpen,
}: TimelinePlannerProps) {
  const [zoom, setZoom] = useState<ZoomLevel>('all')
  const [customStart, setCustomStart] = useState(toISO(new Date()))
  const [customEnd, setCustomEnd] = useState(() => {
    const d = new Date(); d.setMonth(d.getMonth() + 3); return toISO(d)
  })
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState<ItemFormState>(defaultForm())
  const [hovered, setHovered] = useState<string | null>(null)
  const containerRef = useRef<HTMLDivElement>(null)

  const items = config.timeline ?? []

  const allDates = items.flatMap(i => [parseDate(i.date), i.endDate ? parseDate(i.endDate) : parseDate(i.date)])
  const today = new Date()

  let windowStart: Date
  let windowEnd: Date

  if (zoom === 'all') {
    const minDate = allDates.length > 0 ? new Date(Math.min(...allDates.map(d => d.getTime()))) : new Date()
    const maxDate = allDates.length > 0 ? new Date(Math.max(...allDates.map(d => d.getTime()))) : new Date()
    windowStart = new Date(Math.min(minDate.getTime(), today.getTime()))
    windowStart.setDate(windowStart.getDate() - 14)
    windowEnd = new Date(Math.max(maxDate.getTime(), today.getTime()))
    windowEnd.setDate(windowEnd.getDate() + 14)
  } else if (zoom === 'week') {
    windowStart = new Date(today)
    windowStart.setDate(windowStart.getDate() - 7)
    windowEnd = new Date(today)
    windowEnd.setDate(windowEnd.getDate() + 21)
  } else if (zoom === 'custom') {
    windowStart = parseDate(customStart)
    windowEnd = parseDate(customEnd)
    if (windowEnd <= windowStart) {
      windowEnd = new Date(windowStart)
      windowEnd.setMonth(windowEnd.getMonth() + 1)
    }
  } else {
    const months = zoom === '3months' ? 3 : zoom === '6months' ? 6 : 12
    windowStart = new Date(today)
    windowStart.setMonth(windowStart.getMonth() - Math.floor(months / 4))
    windowEnd = new Date(today)
    windowEnd.setMonth(windowEnd.getMonth() + Math.ceil(months * 3 / 4))
  }

  const totalDays = Math.max(1, (windowEnd.getTime() - windowStart.getTime()) / 86400000)

  const xPct = useCallback((d: Date) => {
    const days = (d.getTime() - windowStart.getTime()) / 86400000
    return Math.max(0, Math.min(100, (days / totalDays) * 100))
  }, [windowStart, totalDays])

  const todayPct = xPct(today)

  // Tick labels: weekly for ≤60 days, monthly otherwise
  const useWeekTicks = totalDays <= 60
  const ticks: { label: string; pct: number }[] = []

  if (useWeekTicks) {
    const cur = new Date(windowStart)
    const day = cur.getDay()
    const daysToMonday = day === 0 ? 1 : day === 1 ? 0 : 8 - day
    cur.setDate(cur.getDate() + daysToMonday)
    while (cur <= windowEnd) {
      ticks.push({ label: formatLabel(cur), pct: xPct(cur) })
      cur.setDate(cur.getDate() + 7)
    }
  } else {
    const cur = new Date(windowStart)
    cur.setDate(1)
    if (cur < windowStart) cur.setMonth(cur.getMonth() + 1)
    while (cur <= windowEnd) {
      try {
        const label = cur.toLocaleDateString('de-DE', { month: 'short', year: cur.getMonth() === 0 ? '2-digit' : undefined })
        ticks.push({ label, pct: xPct(cur) })
      } catch { /* skip */ }
      cur.setMonth(cur.getMonth() + 1)
    }
  }

  const openEditForm = (item: TimelineItem) => {
    setForm({
      id: item.id, title: item.title, date: item.date,
      endDate: item.endDate ?? '', type: item.type,
      color: item.color ?? ITEM_COLORS[0],
      description: item.description ?? '', noteId: item.noteId ?? '',
    })
    setShowForm(true)
  }

  const openNewForm = (initialDate?: string) => {
    setForm({ ...defaultForm(), date: initialDate ?? toISO(today) })
    setShowForm(true)
  }

  const saveItem = () => {
    if (!form.title.trim() || !form.date) return
    const newItem: TimelineItem = {
      id: form.id ?? genId(),
      title: form.title.trim(), date: form.date,
      endDate: form.endDate || undefined, type: form.type,
      color: form.color, description: form.description || undefined,
      noteId: form.noteId || undefined,
    }
    let updated = form.id ? items.map(i => i.id === form.id ? newItem : i) : [...items, newItem]
    updated.sort((a, b) => a.date.localeCompare(b.date))
    onConfigSave({ ...config, timeline: updated })
    setShowForm(false)
    setForm(defaultForm())
  }

  const deleteItem = (id: string) => {
    onConfigSave({ ...config, timeline: items.filter(i => i.id !== id) })
  }

  const phases = items.filter(i => i.type === 'phase')
  const points = items.filter(i => i.type !== 'phase')

  const zoomLabels: Record<ZoomLevel, string> = {
    all: 'Alles', week: 'Woche', '3months': '3 Mon.', '6months': '6 Mon.', year: '1 Jahr', custom: 'Zeitraum'
  }

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* Toolbar */}
      <div className="flex items-center gap-2 px-4 py-2 border-b border-gray-100 dark:border-gray-800 flex-shrink-0 flex-wrap">
        <div className="flex items-center bg-gray-100 dark:bg-gray-800 rounded-lg p-0.5 gap-0.5">
          {(['all', 'week', '3months', '6months', 'year', 'custom'] as ZoomLevel[]).map(z => (
            <button
              key={z}
              onClick={() => setZoom(z)}
              className={`px-2.5 py-1 text-xs rounded-md font-medium transition-all
                ${zoom === z ? 'bg-white dark:bg-gray-700 text-gray-800 dark:text-gray-100 shadow-sm' : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300'}`}
            >
              {zoomLabels[z]}
            </button>
          ))}
        </div>
        {zoom === 'custom' && (
          <div className="flex items-center gap-1.5">
            <input
              type="date" value={customStart}
              onChange={e => setCustomStart(e.target.value)}
              className="text-xs px-2 py-1 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg outline-none text-gray-700 dark:text-gray-300"
            />
            <span className="text-xs text-gray-400">–</span>
            <input
              type="date" value={customEnd}
              onChange={e => setCustomEnd(e.target.value)}
              className="text-xs px-2 py-1 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg outline-none text-gray-700 dark:text-gray-300"
            />
          </div>
        )}
        <div className="flex-1" />
        <button
          onClick={() => openNewForm()}
          className="flex items-center gap-1.5 px-3 py-1.5 text-sm bg-yellow-400 hover:bg-yellow-500 text-gray-900 font-medium rounded-lg transition-colors"
        >
          <Plus size={14} />
          Hinzufügen
        </button>
      </div>

      {/* Timeline canvas */}
      <div ref={containerRef} className="flex-1 overflow-y-auto overflow-x-hidden px-8 py-4">
        {items.length === 0 && !showForm && (
          <div className="flex flex-col items-center justify-center h-full gap-3 text-gray-400 dark:text-gray-500">
            <span className="text-4xl">📅</span>
            <p className="text-sm">Noch keine Einträge. Klicke auf "Hinzufügen" um zu starten.</p>
          </div>
        )}

        {items.length > 0 && (() => {
          const AXIS_H = 52        // ticks (24px) + baseline bar (8px) + gap (20px)
          const PHASE_H = 72       // per phase row: bar (36px) + note-link (20px) + gap (16px)
          const POINT_H = 84       // per point row: marker+text (60px) + gap (24px)
          const SECTION_GAP = phases.length > 0 && points.length > 0 ? 28 : 0
          const phasesTop = AXIS_H
          const pointsTop = AXIS_H + phases.length * PHASE_H + SECTION_GAP
          const minH = Math.max(280, pointsTop + points.length * POINT_H + 32)

          return (
            <div className="relative" style={{ minHeight: minH }}>
              {/* Tick labels */}
              <div className="relative h-6">
                {ticks.map((t, i) => (
                  <span
                    key={i}
                    className="absolute text-xs text-gray-400 dark:text-gray-500 transform -translate-x-1/2"
                    style={{ left: `${t.pct}%` }}
                  >
                    {t.label}
                  </span>
                ))}
              </div>

              {/* Tick grid lines */}
              {ticks.map((t, i) => (
                <div
                  key={`grid-${i}`}
                  className="absolute w-px bg-gray-100 dark:bg-gray-800 pointer-events-none"
                  style={{ left: `${t.pct}%`, top: 24, bottom: 0 }}
                />
              ))}

              {/* Timeline baseline */}
              <div className="relative h-1.5 bg-gray-200 dark:bg-gray-700 rounded-full mt-2 mb-5">
                {todayPct >= 0 && todayPct <= 100 && (
                  <div
                    className="absolute top-1/2 w-3 h-3 bg-yellow-400 rounded-full border-2 border-white dark:border-gray-900 shadow transform -translate-x-1/2 -translate-y-1/2"
                    style={{ left: `${todayPct}%` }} title="Heute"
                  />
                )}
              </div>

              {/* Today vertical guide */}
              {todayPct >= 0 && todayPct <= 100 && (
                <div
                  className="absolute w-px bg-yellow-300 dark:bg-yellow-600 opacity-50 pointer-events-none"
                  style={{ left: `${todayPct}%`, top: 0, bottom: 0 }}
                />
              )}

              {/* Phases section label */}
              {phases.length > 0 && (
                <div
                  className="absolute left-0 text-[11px] font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500"
                  style={{ top: phasesTop - 18 }}
                >
                  Phasen
                </div>
              )}

              {/* Phase bars */}
              {phases.map((item, idx) => {
                const startPct = xPct(parseDate(item.date))
                const endPct = item.endDate ? xPct(parseDate(item.endDate)) : startPct + 5
                const widthPct = Math.max(0.8, endPct - startPct)
                const top = phasesTop + idx * PHASE_H
                const linkedNote = item.noteId ? projectNotes.find(n => n.id === item.noteId) : undefined
                return (
                  <div
                    key={item.id}
                    className="absolute group/phase"
                    style={{ left: `${startPct}%`, width: `${widthPct}%`, top }}
                    onMouseEnter={() => setHovered(item.id)}
                    onMouseLeave={() => setHovered(null)}
                  >
                    {/* Phase bar */}
                    <div
                      className="w-full h-9 rounded-xl opacity-85 hover:opacity-100 cursor-pointer transition-opacity flex items-center px-3 gap-2 relative shadow-sm"
                      style={{ backgroundColor: item.color ?? '#f59e0b' }}
                      onClick={() => openEditForm(item)}
                      title={item.title}
                    >
                      <span className="text-xs font-semibold text-white truncate flex-1">{item.title}</span>
                      {item.date && item.endDate && (
                        <span className="text-[10px] text-white/70 flex-shrink-0 hidden sm:block">
                          {formatLabel(parseDate(item.date))} – {formatLabel(parseDate(item.endDate))}
                        </span>
                      )}
                      {hovered === item.id && (
                        <button
                          className="flex-shrink-0 w-6 h-6 flex items-center justify-center rounded-lg bg-black/25 text-white/80 hover:text-white transition-colors"
                          onMouseDown={e => e.stopPropagation()}
                          onClick={e => { e.stopPropagation(); deleteItem(item.id) }}
                          title="Löschen"
                        >
                          <Trash2 size={12} />
                        </button>
                      )}
                    </div>
                    {/* Linked note button below bar */}
                    {linkedNote && onNoteOpen && (
                      <button
                        className="mt-1 flex items-center gap-1 text-xs px-2 py-0.5 rounded-lg transition-colors hover:opacity-80"
                        style={{ color: item.color ?? '#f59e0b', border: `1px solid ${item.color ?? '#f59e0b'}44`, backgroundColor: `${item.color ?? '#f59e0b'}10` }}
                        onMouseDown={e => e.stopPropagation()}
                        onClick={e => { e.stopPropagation(); onNoteOpen(linkedNote) }}
                        title={linkedNote.title || linkedNote.id}
                      >
                        <FileText size={12} className="flex-shrink-0" />
                        <span className="truncate max-w-40">{linkedNote.title || linkedNote.id}</span>
                      </button>
                    )}
                  </div>
                )
              })}

              {/* Points section label */}
              {points.length > 0 && (
                <div
                  className="absolute left-0 text-[11px] font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500"
                  style={{ top: pointsTop - 18 }}
                >
                  Meilensteine & Ereignisse
                </div>
              )}

              {/* Point events — one per row, sequential, no stagger */}
              {points.map((item, idx) => {
                const pct = xPct(parseDate(item.date))
                const top = pointsTop + idx * POINT_H
                const linkedNote = item.noteId ? projectNotes.find(n => n.id === item.noteId) : undefined

                return (
                  <div
                    key={item.id}
                    className="absolute"
                    style={{ left: `${pct}%`, top }}
                    onMouseEnter={() => setHovered(item.id)}
                    onMouseLeave={() => setHovered(null)}
                  >
                    {/* Vertical connector line to row */}
                    <div
                      className="absolute w-px pointer-events-none"
                      style={{ backgroundColor: item.color ?? '#f59e0b', opacity: 0.3, left: 9, top: -8, height: 8 }}
                    />
                    {/* Marker + label row */}
                    <div className="flex items-start gap-2" style={{ transform: 'translateX(-10px)' }}>
                      <div
                        className={`flex-shrink-0 w-5 h-5 mt-0.5 cursor-pointer transition-transform hover:scale-125 shadow-md
                          ${item.type === 'milestone' ? 'rotate-45' : 'rounded-full'}`}
                        style={{ backgroundColor: item.color ?? '#f59e0b' }}
                        onClick={() => openEditForm(item)}
                        title={item.title}
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className="text-sm font-semibold text-gray-800 dark:text-gray-100 cursor-pointer hover:underline"
                            onClick={() => openEditForm(item)}
                          >
                            {item.title}
                          </span>
                          {hovered === item.id && (
                            <button
                              className="text-gray-300 dark:text-gray-600 hover:text-red-400 dark:hover:text-red-500 transition-colors"
                              onClick={e => { e.stopPropagation(); deleteItem(item.id) }}
                              title="Löschen"
                            >
                              <Trash2 size={13} />
                            </button>
                          )}
                        </div>
                        <div className="flex items-center gap-2 mt-0.5">
                          <span className="text-xs text-gray-400 dark:text-gray-500">
                            {formatLabel(parseDate(item.date))}
                          </span>
                          <span className="text-[11px] px-1.5 py-0 rounded-full font-medium"
                            style={{ backgroundColor: `${item.color ?? '#f59e0b'}22`, color: item.color ?? '#f59e0b' }}>
                            {item.type === 'milestone' ? 'Meilenstein' : 'Ereignis'}
                          </span>
                        </div>
                        {item.description && (
                          <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5 max-w-64 line-clamp-1">
                            {item.description}
                          </p>
                        )}
                        {linkedNote && onNoteOpen && (
                          <button
                            className="flex items-center gap-1 mt-0.5 text-xs text-blue-500 dark:text-blue-400 hover:underline"
                            onClick={e => { e.stopPropagation(); onNoteOpen(linkedNote) }}
                            title={linkedNote.title || linkedNote.id}
                          >
                            <FileText size={11} className="flex-shrink-0" />
                            <span className="max-w-40 truncate">{linkedNote.title || linkedNote.id}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )
        })()}
      </div>

      {/* Add / Edit form */}
      {showForm && (
        <div className="border-t border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-4 py-3 flex-shrink-0">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-semibold text-gray-700 dark:text-gray-200">
              {form.id ? 'Eintrag bearbeiten' : 'Neuer Eintrag'}
            </h3>
            <button onClick={() => setShowForm(false)} className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200">
              <X size={16} />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
            <div className="col-span-2">
              <input
                type="text" placeholder="Titel *" value={form.title}
                onChange={e => setForm(f => ({ ...f, title: e.target.value }))}
                className="w-full text-sm px-3 py-1.5 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg outline-none text-gray-800 dark:text-gray-200 placeholder-gray-400"
              />
            </div>
            <div>
              <select
                value={form.type}
                onChange={e => setForm(f => ({ ...f, type: e.target.value as TimelineItem['type'] }))}
                className="w-full text-sm px-3 py-1.5 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg outline-none text-gray-800 dark:text-gray-200"
              >
                <option value="milestone">Meilenstein ◆</option>
                <option value="event">Ereignis ●</option>
                <option value="phase">Phase ▬</option>
              </select>
            </div>
            <div className="flex items-center gap-1">
              {ITEM_COLORS.map(c => (
                <button
                  key={c}
                  className={`w-5 h-5 rounded-full flex-shrink-0 transition-transform hover:scale-110 ${form.color === c ? 'ring-2 ring-offset-1 ring-gray-400 scale-110' : ''}`}
                  style={{ backgroundColor: c }}
                  onClick={() => setForm(f => ({ ...f, color: c }))}
                />
              ))}
            </div>
            <div>
              <label className="text-[10px] text-gray-400 uppercase tracking-wide">Datum *</label>
              <input
                type="date" value={form.date}
                onChange={e => setForm(f => ({ ...f, date: e.target.value }))}
                className="w-full text-sm px-3 py-1 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg outline-none text-gray-800 dark:text-gray-200"
              />
            </div>
            {form.type === 'phase' && (
              <div>
                <label className="text-[10px] text-gray-400 uppercase tracking-wide">Ende</label>
                <input
                  type="date" value={form.endDate}
                  onChange={e => setForm(f => ({ ...f, endDate: e.target.value }))}
                  className="w-full text-sm px-3 py-1 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg outline-none text-gray-800 dark:text-gray-200"
                />
              </div>
            )}
            {projectNotes.length > 0 && (
              <div>
                <label className="text-[10px] text-gray-400 uppercase tracking-wide">Verknüpfte Notiz</label>
                <select
                  value={form.noteId}
                  onChange={e => setForm(f => ({ ...f, noteId: e.target.value }))}
                  className="w-full text-sm px-3 py-1 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg outline-none text-gray-800 dark:text-gray-200"
                >
                  <option value="">– Keine –</option>
                  {projectNotes.map(n => (
                    <option key={n.id} value={n.id}>{n.title || n.id}</option>
                  ))}
                </select>
              </div>
            )}
            <div className="col-span-2">
              <input
                type="text" placeholder="Beschreibung (optional)" value={form.description}
                onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
                className="w-full text-sm px-3 py-1.5 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg outline-none text-gray-800 dark:text-gray-200 placeholder-gray-400"
              />
            </div>
          </div>

          <div className="flex gap-2 mt-2 justify-end">
            <button onClick={() => setShowForm(false)} className="px-3 py-1.5 text-sm text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200">
              Abbrechen
            </button>
            <button
              onClick={saveItem}
              disabled={!form.title.trim() || !form.date}
              className="flex items-center gap-1 px-3 py-1.5 text-sm bg-yellow-400 hover:bg-yellow-500 disabled:opacity-50 text-gray-900 font-medium rounded-lg transition-colors"
            >
              <Check size={13} />
              Speichern
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

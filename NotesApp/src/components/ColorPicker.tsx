import { NoteColor } from '../types'
import { NOTE_COLORS } from '../utils/noteColors'

interface ColorPickerProps {
  current: NoteColor
  onChange: (color: NoteColor) => void
  isDark: boolean
}

export default function ColorPicker({ current, onChange, isDark }: ColorPickerProps) {
  return (
    <div className="flex flex-wrap gap-1.5 p-2 bg-white dark:bg-gray-800 rounded-xl shadow-xl border border-gray-200 dark:border-gray-700 w-56">
      {NOTE_COLORS.map((c) => (
        <button
          key={c.id}
          title={c.label}
          onClick={() => onChange(c.id)}
          className="w-7 h-7 rounded-full border-2 transition-transform hover:scale-110"
          style={{
            backgroundColor: isDark ? c.darkBg : c.bg,
            borderColor: current === c.id ? '#f59e0b' : 'transparent',
            boxShadow: current === c.id ? '0 0 0 2px #f59e0b' : undefined,
          }}
        />
      ))}
    </div>
  )
}

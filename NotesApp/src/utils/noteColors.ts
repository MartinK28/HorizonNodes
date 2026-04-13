import { NoteColor } from '../types'

export interface ColorOption {
  id: NoteColor
  label: string
  bg: string
  border: string
  darkBg: string
  darkBorder: string
}

export const NOTE_COLORS: ColorOption[] = [
  {
    id: 'default',
    label: 'Standard',
    bg: '#ffffff',
    border: '#e2e8f0',
    darkBg: '#1e1e2e',
    darkBorder: '#374151',
  },
  {
    id: 'red',
    label: 'Tomate',
    bg: '#f28b82',
    border: '#ef9a9a',
    darkBg: '#7f1d1d',
    darkBorder: '#991b1b',
  },
  {
    id: 'orange',
    label: 'Flamingo',
    bg: '#fbbc04',
    border: '#fbbf24',
    darkBg: '#78350f',
    darkBorder: '#92400e',
  },
  {
    id: 'yellow',
    label: 'Banane',
    bg: '#fff475',
    border: '#fde68a',
    darkBg: '#713f12',
    darkBorder: '#854d0e',
  },
  {
    id: 'green',
    label: 'Salbei',
    bg: '#ccff90',
    border: '#a3e635',
    darkBg: '#14532d',
    darkBorder: '#166534',
  },
  {
    id: 'teal',
    label: 'Basilikum',
    bg: '#a8f0c6',
    border: '#6ee7b7',
    darkBg: '#134e4a',
    darkBorder: '#115e59',
  },
  {
    id: 'blue',
    label: 'Friedensstifter',
    bg: '#cbf0f8',
    border: '#7dd3fc',
    darkBg: '#0c4a6e',
    darkBorder: '#075985',
  },
  {
    id: 'darkblue',
    label: 'Blaubeere',
    bg: '#aecbfa',
    border: '#93c5fd',
    darkBg: '#1e3a5f',
    darkBorder: '#1e40af',
  },
  {
    id: 'purple',
    label: 'Lavendel',
    bg: '#d7aefb',
    border: '#c084fc',
    darkBg: '#3b0764',
    darkBorder: '#4c1d95',
  },
  {
    id: 'pink',
    label: 'Kirsche',
    bg: '#fdcfe8',
    border: '#f9a8d4',
    darkBg: '#500724',
    darkBorder: '#831843',
  },
  {
    id: 'brown',
    label: 'Sand',
    bg: '#e6c9a8',
    border: '#d4a574',
    darkBg: '#292524',
    darkBorder: '#44403c',
  },
  {
    id: 'gray',
    label: 'Nebel',
    bg: '#e8eaed',
    border: '#d1d5db',
    darkBg: '#1f2937',
    darkBorder: '#374151',
  },
]

export function getColorOption(color: NoteColor): ColorOption {
  return NOTE_COLORS.find((c) => c.id === color) ?? NOTE_COLORS[0]
}

export function getNoteStyle(color: NoteColor, isDark: boolean): React.CSSProperties {
  const opt = getColorOption(color)
  return {
    backgroundColor: isDark ? opt.darkBg : opt.bg,
    borderColor: isDark ? opt.darkBorder : opt.border,
  }
}

import { Plus, Trash2 } from 'lucide-react'
import { Note, NoteColor } from '../types'
import NoteCard from './NoteCard'
import { ActiveView } from '../types'

interface NoteGridProps {
  pinnedNotes: Note[]
  unpinnedNotes: Note[]
  activeView: ActiveView
  viewMode: 'grid' | 'list'
  isDark: boolean
  searchQuery: string
  onOpen: (note: Note) => void
  onPin: (id: string) => void
  onArchive: (id: string) => void
  onDelete: (id: string) => void
  onRestore: (id: string) => void
  onColorChange: (id: string, color: NoteColor) => void
  onCreateNew: () => void
  onEmptyTrash: () => void
}

export default function NoteGrid({
  pinnedNotes,
  unpinnedNotes,
  activeView,
  isDark,
  searchQuery,
  onOpen,
  onPin,
  onArchive,
  onDelete,
  onRestore,
  onColorChange,
  onCreateNew,
  onEmptyTrash,
}: NoteGridProps) {
  const totalNotes = pinnedNotes.length + unpinnedNotes.length
  const isTrash = activeView === 'trash'
  const isArchive = activeView === 'archive'

  // Empty state messages
  const emptyMessages: Record<ActiveView, { title: string; sub: string }> = {
    notes: {
      title: searchQuery ? 'Keine Ergebnisse' : 'Keine Notizen',
      sub: searchQuery
        ? 'Versuche andere Suchbegriffe.'
        : 'Klicke auf + um deine erste Notiz zu erstellen.',
    },
    archive: {
      title: 'Archiv ist leer',
      sub: 'Archivierte Notizen erscheinen hier.',
    },
    trash: {
      title: 'Papierkorb ist leer',
      sub: 'Gelöschte Notizen werden hier aufbewahrt.',
    },
    system: {
      title: 'Keine Systemdateien',
      sub: 'Systemdateien (z.B. Aufgaben-Posteingang) erscheinen hier.',
    },
  }

  const renderCards = (notes: Note[]) =>
    notes.map((note) => (
      <NoteCard
        key={note.id}
        note={note}
        activeView={activeView}
        isDark={isDark}
        onOpen={onOpen}
        onPin={onPin}
        onArchive={onArchive}
        onDelete={onDelete}
        onRestore={onRestore}
        onColorChange={onColorChange}
      />
    ))

  return (
    <div className="flex flex-col h-full">
      {/* Toolbar row */}
      <div className="flex items-center justify-between px-4 pt-4 pb-2">
        <div className="flex items-center gap-2">
          {isTrash && totalNotes > 0 && (
            <button
              onClick={onEmptyTrash}
              className="flex items-center gap-1.5 text-sm text-red-500 hover:text-red-600 dark:text-red-400 dark:hover:text-red-300 font-medium px-3 py-1.5 rounded-lg hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
            >
              <Trash2 size={15} />
              Papierkorb leeren
            </button>
          )}
        </div>
      </div>

      {/* Notes content */}
      <div className="flex-1 overflow-y-auto px-4 pb-24">
        {totalNotes === 0 ? (
          <div className="flex flex-col items-center justify-center h-full min-h-[40vh] text-center">
            <div className="text-6xl mb-4 opacity-20 select-none">
              {isTrash ? '🗑️' : isArchive ? '📦' : '💡'}
            </div>
            <p className="text-gray-500 dark:text-gray-400 font-medium">
              {emptyMessages[activeView].title}
            </p>
            <p className="text-gray-400 dark:text-gray-500 text-sm mt-1">
              {emptyMessages[activeView].sub}
            </p>
          </div>
        ) : (
          <>
            {/* Pinned section */}
            {pinnedNotes.length > 0 && (
              <section className="mb-4">
                <h2 className="text-xs font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-widest mb-2 px-1">
                  Angeheftet
                </h2>
                <div className="notes-masonry">
                  {renderCards(pinnedNotes)}
                </div>
              </section>
            )}

            {/* Other notes section */}
            {unpinnedNotes.length > 0 && (
              <section>
                {pinnedNotes.length > 0 && (
                  <h2 className="text-xs font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-widest mb-2 px-1">
                    Andere
                  </h2>
                )}
                <div className="notes-masonry">
                  {renderCards(unpinnedNotes)}
                </div>
              </section>
            )}
          </>
        )}
      </div>

      {/* FAB - Create new note */}
      {!isTrash && !isArchive && (
        <button
          onClick={onCreateNew}
          className="fixed bottom-6 right-6 w-14 h-14 bg-yellow-400 hover:bg-yellow-500 dark:bg-yellow-500 dark:hover:bg-yellow-400 text-gray-900 rounded-full shadow-lg hover:shadow-xl transition-all duration-150 flex items-center justify-center z-20"
          title="Neue Notiz erstellen"
        >
          <Plus size={26} strokeWidth={2.5} />
        </button>
      )}
    </div>
  )
}
